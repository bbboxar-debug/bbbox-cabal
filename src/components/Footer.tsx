export default function Footer() {
  return (
    <footer className="signature-footer">
      <div className="footer-spark" aria-hidden="true">✧</div>
      <p className="footer-love">El amor empieza por vos.</p>
      <p className="footer-luxury">El Lujo de priorizarte.</p>
      <div className="footer-rule" aria-hidden="true">
        <span></span>♡<span></span>
      </div>
      <div className="footer-links">
        <a href="https://www.instagram.com/bbbox.ar/" target="_blank" rel="noopener noreferrer" className="footer-instagram">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
            <rect x="3" y="3" width="18" height="18" rx="5" />
            <circle cx="12" cy="12" r="4" />
            <circle cx="17.5" cy="6.5" r=".9" fill="currentColor" stroke="none" />
          </svg>
          <span>@bbbox.ar</span>
        </a>
        <span className="footer-link-dot" aria-hidden="true">·</span>
        <a href="https://www.bbbox.com.ar/" target="_blank" rel="noopener noreferrer">www.bbbox.com.ar</a>
      </div>
    </footer>
  );
}
