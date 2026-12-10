import { RejectedWrite } from '../../services/offline-sync.service';
import { describeRejectedWrite, formatRejectedTime } from './layout.component';

function rejectedWrite(overrides: Partial<RejectedWrite>): RejectedWrite {
  return {
    id: 'write-1',
    method: 'POST',
    url: 'https://fmapi.muhit.dev/api/accounts/acct-1/entries',
    body: {},
    status: 400,
    message: 'Principal exceeds outstanding.',
    timestamp: Date.now(),
    ...overrides,
  };
}

describe('describeRejectedWrite', () => {
  it('labels an account creation in plain language without the API path', () => {
    expect(describeRejectedWrite(rejectedWrite({}))).toBe('An account change could not be created');
  });

  it('labels expense and income writes by method', () => {
    expect(describeRejectedWrite(rejectedWrite({
      method: 'PUT',
      url: 'https://fmapi.muhit.dev/api/Expense/Update/7',
    }))).toBe('An expense change could not be saved');

    expect(describeRejectedWrite(rejectedWrite({
      method: 'delete',
      url: 'https://fmapi.muhit.dev/api/Income/Delete/3',
    }))).toBe('An income change could not be deleted');
  });

  it('falls back to a generic queued-change label for other endpoints', () => {
    expect(describeRejectedWrite(rejectedWrite({
      method: 'GET',
      url: 'https://fmapi.muhit.dev/api/Something/Else',
    }))).toBe('A queued change could not be synced');
  });

  it('handles relative URLs that cannot be parsed', () => {
    expect(describeRejectedWrite(rejectedWrite({
      url: '/api/accounts?asOf=2026-12-10',
    }))).toBe('An account change could not be created');
  });
});

describe('formatRejectedTime', () => {
  it('formats a local time of day', () => {
    expect(formatRejectedTime(Date.now())).toMatch(/\d{1,2}:\d{2}/);
  });
});
