import '@testing-library/jest-dom/vitest';

// Mock HTMLCanvasElement.getContext for VideoGuidePlayer in jsdom
if (typeof HTMLCanvasElement !== 'undefined') {
  HTMLCanvasElement.prototype.getContext = (() => ({
    createLinearGradient: () => ({ addColorStop: () => {} }),
    fillRect: () => {},
    strokeRect: () => {},
    fillText: () => {},
    beginPath: () => {},
    arc: () => {},
    fill: () => {},
    fillStyle: '',
    strokeStyle: '',
    font: '',
  })) as unknown as typeof HTMLCanvasElement.prototype.getContext;
}
