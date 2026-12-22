import { Link } from "@tanstack/react-router";

export function NotFound() {
  return (
    <main id="content" className="frame flex-1 py-24">
      <h1 className="text-2xl font-semibold tracking-tight">Page not found</h1>
      <p className="mt-3 text-muted-foreground">
        There is nothing at this address.{" "}
        <Link to="/" className="link">
          Go to the home page
        </Link>
      </p>
    </main>
  );
}
