import Link from "next/link";
export default function NotFound() {
  return (
    <main className="pt-chooser">
      <h1>This client space is unavailable.</h1>
      <p>
        Your access may have changed, or this record is no longer shared.
        Contact your CA firm if you need help.
      </p>
      <Link href="/portal">Choose a business</Link>
    </main>
  );
}
