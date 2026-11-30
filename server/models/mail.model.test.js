import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { SMTPServer } from 'smtp-server';
import { simpleParser } from 'mailparser';
import { checkRateLimit, getMailStatus, sendApplicationMail, validateMailRequest } from './mail.model.js';

const PDF = Buffer.from('%PDF-1.4\n1 0 obj << >> endobj\ntrailer << >>\n%%EOF').toString('base64');

const validPayload = (overrides = {}) => ({
  to: 'recrutement@entreprise.cm',
  subject: 'Candidature – Comptable',
  body: 'Madame, Monsieur,\nVeuillez trouver ci-joint mon CV.\nCordialement.',
  replyTo: 'candidat@exemple.com',
  fromName: 'Awa Ngono',
  copyToSender: true,
  attachments: [{ filename: 'CV Awa Ngono.pdf', content: PDF }],
  ...overrides
});

test('validateMailRequest accepte une demande correcte', () => {
  const request = validateMailRequest(validPayload());
  assert.equal(request.to, 'recrutement@entreprise.cm');
  assert.equal(request.attachments.length, 1);
  assert.equal(request.attachments[0].filename, 'CV Awa Ngono.pdf');
  assert.equal(request.attachments[0].contentType, 'application/pdf');
});

test('validateMailRequest refuse une adresse invalide, un fichier non PDF et une injection d’en-tête', () => {
  assert.throws(() => validateMailRequest(validPayload({ to: 'pas-une-adresse' })), /Adresse du recruteur invalide/);
  assert.throws(() => validateMailRequest(validPayload({ replyTo: '' })), /votre propre adresse/);
  assert.throws(
    () => validateMailRequest(validPayload({ attachments: [{ filename: 'virus.exe', content: Buffer.from('MZ....').toString('base64') }] })),
    /Seuls les fichiers PDF/
  );
  assert.throws(() => validateMailRequest(validPayload({ attachments: [] })), /au moins votre CV/);
  const request = validateMailRequest(validPayload({ subject: 'Objet\r\nBcc: cible@exemple.com' }));
  assert.ok(!/[\r\n]/.test(request.subject));
});

test('checkRateLimit bloque au-delà de 15 envois par heure', () => {
  const now = Date.now();
  for (let index = 0; index < 15; index += 1) checkRateLimit('203.0.113.9', now + index);
  assert.throws(() => checkRateLimit('203.0.113.9', now + 20), /Limite atteinte/);
  assert.doesNotThrow(() => checkRateLimit('203.0.113.9', now + 3601 * 1000));
});

// Envoi réel vers un serveur SMTP local de test.
let server;
const received = [];

before(async () => {
  server = new SMTPServer({
    secure: false,
    authOptional: false,
    disabledCommands: ['STARTTLS'],
    onAuth(auth, _session, callback) {
      if (auth.username === 'robot@douzcv.test' && auth.password === 'motdepasse') return callback(null, { user: auth.username });
      return callback(new Error('Identifiants invalides'));
    },
    onData(stream, session, callback) {
      simpleParser(stream).then((mail) => {
        received.push({ mail, envelope: session.envelope });
        callback();
      }, callback);
    }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  process.env.SMTP_HOST = '127.0.0.1';
  process.env.SMTP_PORT = String(server.server.address().port);
  process.env.SMTP_USER = 'robot@douzcv.test';
  process.env.SMTP_PASS = 'motde passe'.replace(' ', ''); // les espaces sont retirés comme pour Gmail
});

after(() => new Promise((resolve) => server.close(resolve)));

test('sendApplicationMail envoie le message, la copie et la pièce jointe PDF', async () => {
  assert.equal(getMailStatus().configured, true);
  const result = await sendApplicationMail(validateMailRequest(validPayload()));
  assert.deepEqual(result.accepted.sort(), ['candidat@exemple.com', 'recrutement@entreprise.cm']);

  const { mail, envelope } = received.at(-1);
  assert.equal(mail.subject, 'Candidature – Comptable');
  assert.equal(mail.from.value[0].address, 'robot@douzcv.test');
  assert.equal(mail.from.value[0].name, 'Awa Ngono via douzCv');
  assert.equal(mail.replyTo.value[0].address, 'candidat@exemple.com');
  assert.match(mail.text, /ci-joint mon CV/);
  assert.equal(mail.attachments.length, 1);
  assert.equal(mail.attachments[0].filename, 'CV Awa Ngono.pdf');
  assert.equal(mail.attachments[0].content.subarray(0, 4).toString(), '%PDF');
  assert.deepEqual(envelope.rcptTo.map((item) => item.address).sort(), ['candidat@exemple.com', 'recrutement@entreprise.cm']);
});
