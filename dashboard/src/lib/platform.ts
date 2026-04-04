export function isMacOS(): boolean {
  if ('userAgentData' in navigator) {
    return (navigator as any).userAgentData?.platform === 'macOS';
  }
  return /Macintosh|Mac OS X/i.test(navigator.userAgent);
}
