import { TabBarComponent } from './tabbar.component';

describe('TabBarComponent', () => {
  it('keeps Accounts out of the bottom tab bar', () => {
    const component = new TabBarComponent();

    expect(component.tabs.map((tab) => tab.link)).toEqual([
      '/dashboard',
      '/expenses',
      '/categories',
      '/cash-flow',
    ]);
  });
});
