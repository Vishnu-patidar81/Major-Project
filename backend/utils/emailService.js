/**
 * emailService.js - Nodemailer email dispatcher
 * Falls back to console logging in development when credentials are absent
 */

const nodemailer = require('nodemailer');

/**
 * Build a transporter. Uses SMTP env vars when set; otherwise creates an
 * Ethereal (catch-all) test account automatically for development use.
 */
const getTransporter = async () => {
  if (
    process.env.EMAIL_USER &&
    process.env.EMAIL_PASS &&
    process.env.EMAIL_USER !== 'projx@example.com' &&
    process.env.EMAIL_USER !== 'collabx@example.com'
  ) {
    return nodemailer.createTransport({
      host: process.env.EMAIL_HOST || 'smtp.gmail.com',
      port: parseInt(process.env.EMAIL_PORT, 10) || 587,
      secure: false,
      auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS,
      },
    });
  }

  // Development fallback: Ethereal test account
  const testAccount = await nodemailer.createTestAccount();
  const transporter = nodemailer.createTransport({
    host: 'smtp.ethereal.email',
    port: 587,
    secure: false,
    auth: {
      user: testAccount.user,
      pass: testAccount.pass,
    },
  });
  return transporter;
};

/**
 * sendEmail - dispatch an email
 * @param {Object} options
 * @param {string} options.to      - recipient address
 * @param {string} options.subject - email subject
 * @param {string} options.html    - HTML body
 */
const sendEmail = async ({ to, subject, html }) => {
  try {
    const transporter = await getTransporter();

    const info = await transporter.sendMail({
      from: `"CollabX System" <${process.env.EMAIL_USER || 'noreply@collabx.edu'}>`,
      to,
      subject,
      html,
    });

    console.log(`📧 Email sent to ${to} | MessageID: ${info.messageId}`);

    // In dev, print the Ethereal preview URL
    if (nodemailer.getTestMessageUrl(info)) {
      console.log('📬 Preview URL:', nodemailer.getTestMessageUrl(info));
    }

    return { success: true, messageId: info.messageId };
  } catch (error) {
    console.error('Email send error:', error.message);
    // Don't throw — email failure shouldn't crash the API
    return { success: false, error: error.message };
  }
};

module.exports = { sendEmail };
