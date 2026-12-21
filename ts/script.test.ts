const mockCreateBasketStore = jest.fn(() => ({ id: 'store' }));
const mockInitBasketDrawer = jest.fn(() => ({
  open: jest.fn(),
  announce: jest.fn(),
}));
const mockInitContactForm = jest.fn();
const mockRenderOpeningHours = jest.fn();
const mockInitHeroStatus = jest.fn();
const mockInitInfoBarHeight = jest.fn();
const mockInitActiveNav = jest.fn();
const mockInitOrderForm = jest.fn(() => ({
  canOrderToday: jest.fn(() => true),
  refreshAvailability: jest.fn(),
  applyPreferredDay: jest.fn(),
  proceedFromBasket: jest.fn(),
}));
const mockInitBakes = jest.fn(() => ({
  refreshTimeState: jest.fn(),
}));

jest.mock('./basket', () => ({
  createBasketStore: mockCreateBasketStore,
  initBasketDrawer: mockInitBasketDrawer,
}));
jest.mock('./contact', () => ({
  initContactForm: mockInitContactForm,
  renderOpeningHours: mockRenderOpeningHours,
}));
jest.mock('./hero', () => ({
  initHeroStatus: mockInitHeroStatus,
}));
jest.mock('./info-bar', () => ({
  initInfoBarHeight: mockInitInfoBarHeight,
}));
jest.mock('./nav', () => ({
  initActiveNav: mockInitActiveNav,
}));
jest.mock('./order', () => ({
  initOrderForm: mockInitOrderForm,
}));
jest.mock('./today', () => ({
  initBakes: mockInitBakes,
}));

import { initSafely } from './script';

describe('initSafely', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('returns the value from the initializer when it succeeds', () => {
    const result = initSafely(() => 42, 'test feature');

    expect(result).toBe(42);
  });

  it('catches errors and returns null instead of crashing', () => {
    const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});

    const result = initSafely(() => {
      throw new Error('boom');
    }, 'broken feature');

    expect(result).toBeNull();
    // jest.transformer.cjs sets import.meta.env.DEV = false
    expect(errorSpy).not.toHaveBeenCalled();
  });

  it('continues initializing remaining modules when an earlier one throws on boot', async () => {
    jest.resetModules();
    mockInitOrderForm.mockImplementationOnce(() => {
      throw new Error('order form failed');
    });

    await jest.isolateModulesAsync(async () => {
      await import('./script');
    });

    expect(mockInitContactForm).toHaveBeenCalled();
    expect(mockRenderOpeningHours).toHaveBeenCalled();
    expect(mockInitInfoBarHeight).toHaveBeenCalled();
    expect(mockInitActiveNav).toHaveBeenCalled();
  });
});
