// Karma configuration for `ng test`.
//
// There is no system Chrome on this machine, and Playwright's bundled chromium is
// the only one available, so set CHROME_BIN before running:
//
//   $env:CHROME_BIN = "$env:LOCALAPPDATA\ms-playwright\chromium-1255\chrome-win64\chrome.exe"
//   npx ng test --watch=false
//
// The launcher must pass `--headless=new`: old headless never captures, and karma
// then retries for 3 minutes and reports only a timeout.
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
    browsers: ['ChromeHeadlessCI'],
    customLaunchers: {
      ChromeHeadlessCI: {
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
