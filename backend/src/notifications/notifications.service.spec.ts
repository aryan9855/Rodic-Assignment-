import { sendResendEmail } from './notifications.service';

describe('sendResendEmail', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('sends an idempotent plain-text message through Resend', async () => {
    const fetch = jest.spyOn(global, 'fetch').mockResolvedValue(
      new Response('{"id":"email-id"}', { status: 200 }),
    );

    await sendResendEmail({
      apiKey: 'test-key',
      from: 'Rodic <alerts@example.com>',
      to: 'person@example.com',
      subject: 'Grievance update',
      text: 'Status changed.',
      idempotencyKey: 'rodic-notification-42',
    });

    expect(fetch).toHaveBeenCalledWith(
      'https://api.resend.com/emails',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({
          Authorization: 'Bearer test-key',
          'Idempotency-Key': 'rodic-notification-42',
        }),
        body: JSON.stringify({
          from: 'Rodic <alerts@example.com>',
          to: ['person@example.com'],
          subject: 'Grievance update',
          text: 'Status changed.',
        }),
      }),
    );
  });

  it('reports Resend API errors so the outbox can retry', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValue(new Response('', { status: 429 }));

    await expect(sendResendEmail({
      apiKey: 'test-key',
      from: 'alerts@example.com',
      to: 'person@example.com',
      subject: 'Grievance update',
      text: 'Status changed.',
      idempotencyKey: 'rodic-notification-43',
    })).rejects.toThrow('Resend rejected the email with HTTP 429');
  });
});
