const BREVO_API_URL = 'https://api.brevo.com/v3/smtp/email';

export async function sendVerificationEmail(to, name, verificationUrl) {
  const apiKey = process.env.BREVO_API_KEY;
  if (!apiKey) {
    throw new Error('Missing BREVO_API_KEY environment variable');
  }

  const senderEmail = process.env.EMAIL_USER || 'saadfitzyyy@gmail.com';
  const displayName = name || 'there';

  const response = await fetch(BREVO_API_URL, {
    method: 'POST',
    headers: {
      accept: 'application/json',
      'api-key': apiKey,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      sender: { name: 'Quick Fashion', email: senderEmail },
      to: [{ email: to, name: displayName }],
      subject: 'Verify your Quick Fashion account',
      htmlContent: `
        <div style="font-family: Arial, sans-serif; max-width: 520px; margin: 0 auto; padding: 24px; color: #222;">
          <h2 style="margin-bottom: 12px;">Welcome to Quick Fashion, ${displayName}!</h2>
          <p style="line-height: 1.5; margin-bottom: 20px;">
            Thanks for signing up. Please verify your email address by clicking the button below. This link expires in 24 hours.
          </p>
          <a href="${verificationUrl}"
             style="display: inline-block; padding: 12px 24px; background-color: #111; color: #fff; text-decoration: none; border-radius: 4px; font-weight: 600;">
            Verify Email
          </a>
          <p style="margin-top: 20px; font-size: 13px; color: #666;">
            If the button doesn't work, copy and paste this link into your browser:<br />
            <a href="${verificationUrl}" style="color: #444;">${verificationUrl}</a>
          </p>
        </div>
      `,
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Brevo API error (${response.status}): ${errorText}`);
  }
}
