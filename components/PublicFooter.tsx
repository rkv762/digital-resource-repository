// FR-13.10: terms of use, disclaimer, privacy notice, and a link to the
// cookie notice, on every public page. One shared component so these links
// never drift between the home page, item pages, About, Contact, etc.
export default function PublicFooter() {
  return (
    <footer className="mt-12 border-t border-slate-200 bg-slate-50 py-6 text-xs text-slate-500">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4">
        <p>&copy; {new Date().getFullYear()} ITPED/AIDA — Digital Resource Repository for DISCOMs.</p>
        <nav className="flex flex-wrap gap-4">
          <a href="/about" className="hover:underline">About</a>
          <a href="/contact" className="hover:underline">Contact Us</a>
          <a href="/terms" className="hover:underline">Terms of Use</a>
          <a href="/privacy" className="hover:underline">Privacy Notice</a>
        </nav>
      </div>
    </footer>
  );
}
