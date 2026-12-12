import Link from "next/link";
export default function Page() {
  return (
    <main className="pt-chooser">
      <h1>This client space is unavailable.</h1>
      <p>
        The record may no longer be shared, or your access may have changed.
        Contact your CA firm for help.
      </p>
      <Link href="/portal">Choose an available business</Link>
    </main>
  );
}
