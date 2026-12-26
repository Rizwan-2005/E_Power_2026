import '@testing-library/jest-dom';

// jsdom does not implement SVGElement.prototype.createSVGRect, which Leaflet checks
// at module import time to enable its SVG vector renderer (used by Circle/Polyline).
if (typeof document !== 'undefined') {
  const originalCreateElementNS = document.createElementNS.bind(document);
  document.createElementNS = (namespaceURI, qualifiedName, options) => {
    const el = originalCreateElementNS(namespaceURI, qualifiedName, options);
    if (namespaceURI === 'http://www.w3.org/2000/svg' && qualifiedName === 'svg' && !('createSVGRect' in el)) {
      el.createSVGRect = () => ({ x: 0, y: 0, width: 0, height: 0 });
    }
    return el;
  };
}
