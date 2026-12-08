import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildTechnicianWhatsAppUrl,
  generateTechnicianWhatsAppBatchMessage,
  generateTechnicianWhatsAppMessage,
  normalizeIndianPhoneNumber,
} from '../src/utils/whatsapp.ts';

test('normalizes supported Indian mobile number formats and rejects invalid numbers', () => {
  assert.equal(normalizeIndianPhoneNumber('98765 43210'), '919876543210');
  assert.equal(normalizeIndianPhoneNumber('+91 (98765) 43210'), '919876543210');
  assert.equal(normalizeIndianPhoneNumber('09876543210'), '919876543210');
  assert.equal(normalizeIndianPhoneNumber('12345 67890'), null);
  assert.equal(normalizeIndianPhoneNumber('987654321'), null);
});

test('message generator includes available ticket details and omits unavailable fields', () => {
  const message = generateTechnicianWhatsAppMessage({
    id: 'database-id-must-not-be-included',
    serialNo: 'SN-104', serviceNo: 'SRV-104', complaintDate: '2026-11-10',
    customerName: 'Anita', mobile: '9876543210', area: 'Ashok Nagar', townVillage: 'Kakinada',
    invoiceNumber: '', invoiceDate: '', modelNumber: 'FS518YATU', complaintType: 'repair',
    attendedDate: '', technicianId1: '', technicianName1: '', technicianId2: '', technicianName2: '',
    status: 'urgent', notes: '',
  }, { name: 'Murthy', phone: '9876543210' });

  assert.match(message, /Hello Murthy/);
  assert.match(message, /Ticket Number: SRV-104/);
  assert.match(message, /Current Status: Urgent/);
  assert.match(message, /Service Address: Ashok Nagar, Kakinada/);
  assert.match(message, /Model: FS518YATU/);
  assert.match(message, /Priority: Urgent/);
  assert.doesNotMatch(message, /undefined|null|database-id-must-not-be-included|Product Category:/);
});

test('general service is labeled correctly in single and batch messages', () => {
  const ticket = {
    id: 'one', serialNo: 'SN-1', serviceNo: 'SRV-1', complaintDate: '2026-11-10',
    customerName: 'Anita', mobile: '', area: 'Ashok Nagar', townVillage: 'Kakinada',
    invoiceNumber: '', invoiceDate: '', modelNumber: '', complaintType: 'general-service',
    attendedDate: '', technicianId1: '', technicianName1: '', technicianId2: '', technicianName2: '',
    status: 'open', notes: '',
  };
  const technician = { name: 'Ajith', phone: '9154242341' };
  assert.match(generateTechnicianWhatsAppMessage(ticket, technician), /Service Type: General Service/);
  assert.match(generateTechnicianWhatsAppBatchMessage([ticket], technician, 'Ashok Nagar', 'Kakinada'),
    /Service Type: General Service/);
});

test('WhatsApp URL encodes the message and rejects invalid numbers', () => {
  const url = buildTechnicianWhatsAppUrl('+91 98765 43210', '*Ticket*\nHello there');
  assert.match(url, /^https:\/\/wa\.me\/919876543210\?/);
  assert.match(url, /text=\*Ticket\*%0AHello%20there/);
  assert.equal(buildTechnicianWhatsAppUrl('111', 'message'), null);
});

test('batch WhatsApp message includes every ticket and omits unavailable fields', () => {
  const makeTicket = (id, customerName, serviceNo) => ({
    id, serialNo: '', serviceNo, complaintDate: '2026-11-10',
    customerName, mobile: '', area: 'Ashok Nagar', townVillage: 'Kakinada',
    invoiceNumber: '', invoiceDate: '', modelNumber: '', complaintType: 'repair',
    attendedDate: '', technicianId1: '', technicianName1: '', technicianId2: '', technicianName2: '',
    status: 'open', notes: '',
  });
  const message = generateTechnicianWhatsAppBatchMessage([
    makeTicket('one', 'Ravi', 'SRV-101'),
    makeTicket('two', 'Lakshmi', 'SRV-102'),
  ], { name: 'Ajith', phone: '9154242341' }, 'Ashok Nagar', 'Kakinada');

  assert.match(message, /2 service tickets for Ashok Nagar, Kakinada/);
  assert.match(message, /Ticket Number: SRV-101/);
  assert.match(message, /Ticket Number: SRV-102/);
  assert.match(message, /Assigned Technician: Ajith/);
  assert.doesNotMatch(message, /undefined|null|Customer Phone:/);
});