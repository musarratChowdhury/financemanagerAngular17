// Karma configuration for `ng test`.
//
// Why this file exists: with no `karmaConfig`, the Angular builder supplies its own
// defaults, and those launch `browsers: ['Chrome']` — a real, windowed Chrome. There
// is no system Chrome on the dev machine here, so `ng test` never captured a browser
// and reported only a timeout. With `karmaConfig` set the builder stops supplying its
// defaults entirely, including the `ChromeHeadlessNoSandbox` launcher the CI workflow
// asks for — so that name is registered below, and both paths use it.
//
// Playwright's bundled chromium is the only Chrome available locally, so set
// CHROME_BIN before running:
//
//   $env:CHROME_BIN = "$env:LOCALAPPDATA\ms-playwright\chromium-1255\chrome-win64\chrome.exe"
//   npx ng test --watch=false
module.exports = function (config) {
  config.set({
    frameworks: ['jasmine', '@angular-devkit/build-angular'],
    plugins: [
      require('karma-jasmine'),
      require('karma-chrome-launcher'),
      require('karma-jasmine-html-reporter'),
      require('karma-coverage'),
      require('@angular-devkit/build-angular/plugins/karma'),
    ],
    reporters: ['progress', 'kjhtml'],
    browsers: ['ChromeHeadlessNoSandbox'],
    customLaunchers: {
      // The runner is containerised (CI) and windowless (local), so it needs
      // --no-sandbox, and without --disable-dev-shm-usage the /dev/shm default is
      // large enough to crash Chrome on some environments.
      ChromeHeadlessNoSandbox: {
        base: 'ChromeHeadless',
        flags: [
          '--headless=new',
          '--no-sandbox',
          '--disable-gpu',
          '--disable-dev-shm-usage',
        ],
      },
    },
  });
};
