import type { ServiceRequest } from '../types';

export interface WhatsAppTechnician {
  name: string;
  phone: string;
}

export function normalizeIndianPhoneNumber(phone: string): string | null {
  const digits = phone.replace(/\D/g, '');
  if (/^[6-9]\d{9}$/.test(digits)) return `91${digits}`;
  if (/^0[6-9]\d{9}$/.test(digits)) return `91${digits.slice(1)}`;
  if (/^91[6-9]\d{9}$/.test(digits)) return digits;
  return null;
}

export function buildTechnicianWhatsAppUrl(phone: string, message: string): string | null {
  const normalizedPhone = normalizeIndianPhoneNumber(phone);
  if (!normalizedPhone || !message.trim()) return null;
  return `https://wa.me/${normalizedPhone}?text=${encodeURIComponent(message)}`;
}

export function openTechnicianWhatsApp(
  phone: string,
  message: string,
  handoffWindow?: Window | null,
): boolean {
  const url = buildTechnicianWhatsAppUrl(phone, message);
  if (!url) return false;

  if (handoffWindow) {
    handoffWindow.opener = null;
    handoffWindow.location.href = url;
    return true;
  }

  const opened = window.open(url, '_blank');
  if (!opened) return false;
  opened.opener = null;
  return true;
}

function indiaDate(value: string | Date): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata',
  }).format(date);
}

function complaintLabel(type: ServiceRequest['complaintType']): string {
  const labels: Record<ServiceRequest['complaintType'], string> = {
    installation: 'Installation',
    'gas-refill': 'Gas Refill',
    repair: 'Repair',
    maintenance: 'Maintenance',
    'noise-issue': 'Noise Issue',
    'water-leakage': 'Water Leakage',
    'remote-issue': 'Remote Issue',
    other: 'Other',
  };
  return labels[type] ?? '';
}

export function generateTechnicianWhatsAppMessage(
  ticket: ServiceRequest,
  technician: WhatsAppTechnician,
): string {
  const sections: string[] = [
    '*BALA TRIPURA ARCADE*\n*BLUE STAR SERVICE ASSIGNMENT*',
    `Hello ${technician.name.trim()},\n\nA service ticket has been assigned to you.`,
  ];
  const addSection = (title: string, rows: string[]) => {
    const presentRows = rows.filter(Boolean);
    if (presentRows.length) sections.push(`*${title}*\n${presentRows.join('\n')}`);
  };

  const ticketNumber = ticket.serviceNo?.trim();
  const serviceAddress = [ticket.area?.trim(), ticket.townVillage?.trim()].filter(Boolean).join(', ');
  const complaint = complaintLabel(ticket.complaintType);
  const statusLabels: Record<ServiceRequest['status'], string> = {
    open: 'Open', 'in-progress': 'In Progress', completed: 'Completed', cancelled: 'Cancelled', urgent: 'Urgent',
  };
  const complaintDate = ticket.complaintDate ? indiaDate(ticket.complaintDate) : '';
  const assignedDate = indiaDate(new Date());

  addSection('SERVICE DETAILS', [
    ticketNumber ? `Ticket Number: ${ticketNumber}` : '',
    ticket.customerName?.trim() ? `Customer Name: ${ticket.customerName.trim()}` : '',
    ticket.mobile?.trim() ? `Customer Phone: ${ticket.mobile.trim()}` : '',
    serviceAddress ? `Service Address: ${serviceAddress}` : '',
    ticket.area?.trim() ? `Area: ${ticket.area.trim()}` : '',
    ticket.townVillage?.trim() ? `Town: ${ticket.townVillage.trim()}` : '',
  ]);
  addSection('PRODUCT DETAILS', [
    ticket.modelNumber?.trim() ? `Model: ${ticket.modelNumber.trim()}` : '',
    ticket.serialNo?.trim() ? `Serial Number: ${ticket.serialNo.trim()}` : '',
  ]);
  addSection('COMPLAINT DETAILS', [
    complaint ? `Issue: ${complaint}` : '',
    complaint ? `Service Type: ${complaint}` : '',
    statusLabels[ticket.status] ? `Current Status: ${statusLabels[ticket.status]}` : '',
    ticket.status === 'urgent' ? 'Priority: Urgent' : '',
    complaintDate ? `Complaint Date: ${complaintDate}` : '',
    ticket.notes?.trim() ? `Remarks: ${ticket.notes.trim()}` : '',
  ]);
  addSection('ASSIGNMENT', [
    `Assigned Technician: ${technician.name.trim()}`,
    assignedDate ? `Assigned Date: ${assignedDate}` : '',
  ]);

  sections.push('Please contact the customer, attend the service request, and update the ticket status after completion.');
  sections.push('Thank you,\n*Bala Tripura Arcade*\nAuthorized Blue Star Dealer\nKakinada, Andhra Pradesh');
  return sections.join('\n\n');
}

export function generateTechnicianWhatsAppBatchMessage(
  tickets: ServiceRequest[],
  technician: WhatsAppTechnician,
  area: string,
  town: string,
): string {
  if (tickets.length === 0) return '';

  const statusLabels: Record<ServiceRequest['status'], string> = {
    open: 'Open', 'in-progress': 'In Progress', completed: 'Completed', cancelled: 'Cancelled', urgent: 'Urgent',
  };
  const ticketSections = tickets.map((ticket, index) => {
    const ticketNumber = ticket.serviceNo?.trim();
    const complaint = complaintLabel(ticket.complaintType);
    const rows = [
      ticketNumber ? `Ticket Number: ${ticketNumber}` : '',
      ticket.customerName?.trim() ? `Customer: ${ticket.customerName.trim()}` : '',
      ticket.mobile?.trim() ? `Customer Phone: ${ticket.mobile.trim()}` : '',
      complaint ? `Issue: ${complaint}` : '',
      complaint ? `Service Type: ${complaint}` : '',
      ticket.modelNumber?.trim() ? `Model: ${ticket.modelNumber.trim()}` : '',
      ticket.serialNo?.trim() ? `Serial Number: ${ticket.serialNo.trim()}` : '',
      statusLabels[ticket.status] ? `Status: ${statusLabels[ticket.status]}` : '',
      ticket.complaintDate ? `Complaint Date: ${indiaDate(ticket.complaintDate)}` : '',
      ticket.notes?.trim() ? `Remarks: ${ticket.notes.trim()}` : '',
    ].filter(Boolean);
    return `*${index + 1}. Service Ticket*\n${rows.join('\n')}`;
  });

  return [
    '*BALA TRIPURA ARCADE*\n*BLUE STAR SERVICE ASSIGNMENT*',
    `Hello ${technician.name.trim()},\n\nPlease find ${tickets.length} service ${tickets.length === 1 ? 'ticket' : 'tickets'} for ${area}, ${town}.`,
    `*AREA DETAILS*\nArea: ${area}\nTown: ${town}`,
    '*SERVICE TICKETS*',
    ...ticketSections,
    `*ASSIGNMENT*\nAssigned Technician: ${technician.name.trim()}\nAssigned Date: ${indiaDate(new Date())}`,
    'Please contact each customer, attend the service requests, and update the ticket status after completion.',
    'Thank you,\n*Bala Tripura Arcade*\nAuthorized Blue Star Dealer\nKakinada, Andhra Pradesh',
  ].join('\n\n');
}