# AWS test deployment

This is a disposable, single-server test environment. It has no scheduled database backups or Lightsail snapshots. Docker volumes survive ordinary restarts, but losing the server can lose all database records. Use fictional records. This setup is not a production release certification.

## 1. Create the server

In Lightsail select Mumbai (`ap-south-1`), Linux/Unix, OS Only and Ubuntu. This test deployment uses the 1 GB RAM plan with 2 GB swap; PostgreSQL settings in Compose are reduced for light test traffic. A 2 GB plan provides more headroom. The existing instance is named `qudio-account-test`; the local Compose project and image names remain `qudio-test`. Check the price and credit eligibility in your account before creating resources. Leave automatic snapshots disabled. Attach a static public IPv4 address. Allow inbound TCP 80 and 443; restrict SSH TCP 22 to your own public IP (or explicitly allow Lightsail browser SSH). Do not open 3000 or 5432. Keep the IPv6 firewall equally restrictive if enabled.

For a server with IPv4 `203.0.113.10`, a test hostname is `qudio.203-0-113-10.sslip.io`. Substitute the actual public address. This uses third-party DNS and does not register a domain. Caddy obtains a certificate once the hostname resolves and ports 80/443 are reachable. Do not put a CDN or another proxy in front of Caddy with this configuration: its IP header intentionally uses the direct peer address.

## 2. Prepare AWS storage and email

- Create a dedicated **S3 general-purpose bucket** in Mumbai with Block Public Access enabled and default server-side encryption. Keep versioning off for disposable test data. Do not make documents public or enable website hosting. Same-origin server uploads do not require bucket CORS.
- Create a dedicated IAM identity with programmatic access limited to this test bucket. Use the policy template below, substituting the exact bucket name. These application keys must not grant access to other services or buckets. Keep them on the server, outside Git and chat. Enable MFA on the AWS account's human administrator.
- In SES in Mumbai, verify an email address you own and verify every intended test recipient while in the sandbox. In **SMTP settings**, choose **Create IAM credentials** in the **IAM SMTP credentials** card. These credentials differ from ordinary AWS API keys. The deployment uses the regional SES SMTP endpoint rather than a Mail Manager ingress endpoint. Use the verified address as `SMTP_FROM`. You do not need to own the sslip.io hostname to verify your personal sender email. Sending to arbitrary unverified recipients requires SES production access.
- Check the SMTP IAM user's **Permissions** after creating it. It must actually have `ses:SendRawEmail` permission for the verified sender identity in the selected region. SMTP authentication can succeed even if the user has no sending policies; actual messages then fail with `554 Access denied`. A least-privilege policy can scope this action to `arn:aws:ses:REGION:ACCOUNT_ID:identity/VERIFIED_EMAIL`. In the test deployment, attaching that missing permission resolved SES rejection and an actual delivery-check message was accepted; the application's verification resend then returned success without a new mail-delivery error. Inbox arrival remains a recipient-side acceptance check.
- Set a small AWS cost budget and credit alerts. Alerts do not enforce a spending cap. Check the account's Free/Paid plan and credit expiry in Billing.

Example S3 IAM policy (not a bucket policy):

```json
{
  "Version": "2012-10-17",
  "Statement": [{
    "Effect": "Allow",
    "Action": ["s3:GetObject", "s3:PutObject", "s3:DeleteObject"],
    "Resource": "arn:aws:s3:::YOUR-EXACT-TEST-BUCKET/*"
  }]
}
```

## 3. Build the Linux image on your computer

Start Docker Desktop in Linux container mode. From this repository in PowerShell:

```powershell
docker build --platform linux/amd64 -f deploy/aws/Dockerfile -t qudio-test:latest .
docker save -o qudio-test-image.tar qudio-test:latest
```

The build installs dependencies from the lockfile and builds Next.js without development environment files. The Docker ignore file excludes secrets, local build output, Git metadata and SSH keys. No secret is passed as a build argument. Node 24 runs both Next.js and the existing TypeScript worker. The runtime includes the source and dependencies needed by the worker and migrations.

The deployment preparation updates Next.js and its pinned env/Windows SWC packages from 16.4.0 to 16.4.5 to address published Next.js advisories. Authentication dependencies remain at their existing versions. The build still reports moderate advisories in the Drizzle Kit development-tool chain; this deployment does not run its development server or CLI. The migration container uses the Drizzle ORM migration API.

After building, `node scripts/test-deployment.mjs` checks the image using a uniquely named, disposable local Compose project. It checks fresh migrations, login/portal page rendering, a protected-page redirect, non-root execution, excluded environment files and a bounded worker cycle. It does not send email or use AWS credentials. It removes only the containers and volumes belonging to that test project. AWS email/storage and public HTTPS still require live checks after upload.

Download your Lightsail SSH key to a private location on your computer. Replace the key path and server address below. Do not paste the private key in chat or place it in the repository.

```powershell
ssh -i "C:\path\LightsailKey.pem" ubuntu@SERVER_IP "mkdir -p ~/qudio-test/deploy/aws"
scp -i "C:\path\LightsailKey.pem" qudio-test-image.tar ubuntu@SERVER_IP:~/qudio-test/
scp -i "C:\path\LightsailKey.pem" deploy/aws/compose.yaml deploy/aws/Caddyfile deploy/aws/init-db.sh deploy/aws/configure.mjs deploy/aws/.env.example ubuntu@SERVER_IP:~/qudio-test/deploy/aws/
```

## 4. Install Docker on Ubuntu and configure the server

Connect over SSH. Install Docker Engine and its Compose plugin using the official Ubuntu installation instructions: <https://docs.docker.com/engine/install/ubuntu/>. Commands below use `sudo docker`, so adding your user to the Docker group is unnecessary.

```bash
cd ~/qudio-test
sudo docker load -i qudio-test-image.tar
sudo docker run --rm --user "$(id -u):$(id -g)" \
  -v "$PWD/deploy/aws:/setup" -w /setup \
  --entrypoint node qudio-test:latest configure.mjs YOUR.TEST.HOSTNAME
nano deploy/aws/.env
chmod 600 deploy/aws/.env
```

The configure command generates three independent secrets and refuses to overwrite an existing `.env`. Fill the blank SMTP and S3 settings in the editor. Enter only a hostname in `APP_HOSTNAME`; Compose derives the HTTPS authentication origin. Leave the generated database passwords and auth secret unchanged. Use single quotes around environment values containing a literal `$` or `#` to avoid Compose interpolation/comment handling. Do not run `docker compose config` without `--quiet`, since it can print resolved credentials.

Keep `.env` with this database volume. Database role passwords are set only at first initialization; editing the file later does not change existing database passwords. Retain the auth secret as well, because existing encrypted account/queue data depends on it.

## 5. Launch

Run in `~/qudio-test`:

```bash
sudo docker compose --env-file deploy/aws/.env -f deploy/aws/compose.yaml config --quiet
sudo docker compose --env-file deploy/aws/.env -f deploy/aws/compose.yaml up -d --no-build
sudo docker compose --env-file deploy/aws/.env -f deploy/aws/compose.yaml ps -a
sudo docker compose --env-file deploy/aws/.env -f deploy/aws/compose.yaml logs --tail 50 migrate web worker caddy
```

PostgreSQL initializes a non-superuser application role. A one-off migration container applies the reviewed SQL before the app and worker start. Its guard accepts only the Compose `postgres/qudio_testing` database as `qudio_app`; the existing local migration script is unchanged. A database advisory lock serializes concurrent migration runs. The `migrate` container exiting with status 0 is expected.

Only Caddy publishes host ports. It overwrites `X-Qudio-Client-IP` for authentication rate limiting; the app and database have no public host ports. Logs are size-limited. There is no backup service or automatic snapshot configuration.

Open `https://YOUR.TEST.HOSTNAME/register`. Verify an owner email, log in, enroll staff MFA, create a firm, create a fictional client/work/request, and upload/download a small test document. Invite a separately verified SES test recipient. Confirm the worker sends its invitation, and test explicit portal sharing, acceptance and revocation. Test a near-limit upload as well. Check Billing after the first day. Never run the local fixture integration suites against this deployment.

If HTTPS fails, verify public DNS and inbound 80/443, then inspect Caddy logs. If invitations remain queued, inspect worker logs and SES sandbox recipient verification. Do not post logs containing invitation links or credentials publicly.

## Updates and stopping

For homepage-only changes with **no dependency, database or worker changes**, a smaller prebuilt update is also supported by `deploy/aws/Dockerfile.prebuilt`. First build and browser-test the full Linux image locally. Inside its Linux container, archive `.next` (excluding `.next/cache`), `public`, `src`, `scripts`, `next.config.ts`, `tsconfig.json`, `package.json` and `package-lock.json`, with `Dockerfile.prebuilt` included as `Dockerfile`. Create the tar archive inside Linux to preserve Next.js's symlinks; exporting those directories directly onto Windows can fail or damage the symlinks.

Transfer the archive over SSH, verify its checksum and extract into a new release directory. Building that directory against the existing `qudio-test:latest` image verifies that the lockfile matches byte for byte before reusing `node_modules`. It copies the already-compiled app; it does not run a Next.js build on the small server. Keep a tag for the previous image before tagging the new release as latest. Apply this homepage-only update using `up -d --no-deps --force-recreate web`, with the same Compose/env-file flags as below. Leave PostgreSQL, its volume, the worker and `.env` unchanged. If validation fails, retag the previous image as latest and recreate only `web`. A homepage update does not require rerunning migrations.

Build and transfer the next Linux image, load it, then run:

```bash
sudo docker compose --env-file deploy/aws/.env -f deploy/aws/compose.yaml stop web worker
sudo docker compose --env-file deploy/aws/.env -f deploy/aws/compose.yaml run --rm migrate
sudo docker compose --env-file deploy/aws/.env -f deploy/aws/compose.yaml up -d --no-build --force-recreate web worker
```

If migration fails, stop and investigate before starting the updated app. To stop the environment without deleting volumes:

```bash
sudo docker compose --env-file deploy/aws/.env -f deploy/aws/compose.yaml down
```

Do not use `down -v` unless you intentionally want to erase the test database and certificate state. Stopping containers does not stop Lightsail billing; delete unwanted AWS resources deliberately in the console when testing ends. Instance disks, S3 objects and other resources may keep accruing charges independently. The existing storage-cleanup CLI remains local-only; reconcile abandoned test uploads before extending this environment into a long-running service.

References: [Lightsail setup](https://docs.aws.amazon.com/lightsail/latest/userguide/getting-started-with-amazon-lightsail.html), [firewall](https://docs.aws.amazon.com/lightsail/latest/userguide/amazon-lightsail-firewall-rules-reference.html), [SES sandbox](https://docs.aws.amazon.com/ses/latest/dg/request-production-access.html), [test DNS](https://nip.io/), [Caddy HTTPS](https://caddyserver.com/docs/automatic-https).

## Verified test deployment, 2026-12-23

The Linux/amd64 image built successfully with Next.js 16.4.5 and Node 24. All 22 unit tests passed. The disposable local deployment smoke check passed fresh database migrations, page rendering, the unauthenticated workspace redirect, non-root app execution, environment-file exclusion and a bounded worker cycle. The Caddy configuration validated.

The image was transferred to the user's Lightsail test instance and its SHA-256 checksum verified before loading. Fresh migrations completed successfully; PostgreSQL was healthy and the web, worker and Caddy containers were running. Only HTTP/HTTPS host ports were published by Compose. Actual S3 put/get/delete and SES SMTP authentication passed without sending a message or logging credentials. The temporary S3 object was removed.

Public HTTPS checks returned 200 for the home page, registration, staff login and portal login. Unauthenticated session lookup returned null, workspace access redirected to login, and HTTP redirected to HTTPS. This confirms deployment and entry-page availability; live email delivery and the user's authenticated business journeys still require acceptance testing. SES sandbox recipient restrictions and the disposable/no-backup limits above still apply.
