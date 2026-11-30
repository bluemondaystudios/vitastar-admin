import logoUrl from '../assets/logo.png';

// The Vitastar logo and wordmark, as on vitastar.co.za.
export function Logo({ size = 'md' }: { size?: 'md' | 'lg' }) {
  return (
    <span className={`logo logo-${size}`}>
      <img className="logo-mark" src={logoUrl} alt="" width={size === 'lg' ? 96 : 40} height={size === 'lg' ? 96 : 40} />
      <span className="logo-text">
        <span className="logo-name">Vitastar</span>
        <span className="logo-tag">Records</span>
      </span>
    </span>
  );
}
