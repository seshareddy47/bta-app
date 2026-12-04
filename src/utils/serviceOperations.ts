import type { SupabaseClient } from '@supabase/supabase-js';
import type { Employee, ServiceRequest } from '../types';

export type ServiceTechnician = Pick<Employee, 'id' | 'empId' | 'name' | 'phone' | 'status'>;

export const ACTIVE_SERVICE_STATUSES = ['open', 'in-progress', 'urgent'] as const;

export function isUrgentService(
  service: Pick<ServiceRequest, 'status' | 'complaintDate'>, now: Date,
): boolean {
  if (service.status !== 'open' || !/^\d{4}-\d{2}-\d{2}$/.test(service.complaintDate)) return false;

  const complaintTime = Date.parse(`${service.complaintDate}T00:00:00Z`);
  if (!Number.isFinite(complaintTime)
    || new Date(complaintTime).toISOString().slice(0, 10) !== service.complaintDate) return false;
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return today - complaintTime > 5 * 24 * 60 * 60 * 1000;
}

export interface ServiceAreaCoordinates {
  town: string;
  area: string;
  latitude: number;
  longitude: number;
}

export interface ServiceAreaGroup {
  key: string;
  town: string;
  area: string;
  tickets: ServiceRequest[];
  coordinates: { latitude: number; longitude: number } | null;
}

export function normalizeLocationName(value: string | null | undefined): string {
  return (value ?? '').trim().toLocaleLowerCase('en');
}

export function hasValidCoordinates(latitude: number, longitude: number): boolean {
  return Number.isFinite(latitude) && Number.isFinite(longitude)
    && latitude >= -90 && latitude <= 90
    && longitude >= -180 && longitude <= 180;
}

export function groupServicesByArea(
  services: ServiceRequest[], coordinates: ServiceAreaCoordinates[],
): ServiceAreaGroup[] {
  const coordinateByKey = new Map<string, ServiceAreaCoordinates>();
  for (const coordinate of coordinates) {
    const town = normalizeLocationName(coordinate.town);
    const area = normalizeLocationName(coordinate.area);
    if (!town || !area || !hasValidCoordinates(coordinate.latitude, coordinate.longitude)) continue;
    coordinateByKey.set(JSON.stringify([town, area]), coordinate);
  }

  const groups = new Map<string, ServiceAreaGroup>();
  for (const service of services) {
    const townName = service.townVillage?.trim() ?? '';
    const areaName = service.area?.trim() ?? '';
    const key = JSON.stringify([normalizeLocationName(townName), normalizeLocationName(areaName)]);
    let group = groups.get(key);
    if (!group) {
      const coordinate = coordinateByKey.get(key);
      group = {
        key,
        town: townName || 'Unknown town',
        area: areaName || 'Unknown area',
        tickets: [],
        coordinates: coordinate
          ? { latitude: coordinate.latitude, longitude: coordinate.longitude }
          : null,
      };
      groups.set(key, group);
    }
    group.tickets.push(service);
  }

  return [...groups.values()];
}

// Static list of known localities shown as autosuggestions when Town/Village is Kakinada.
// Users can still type any other value — this is not a restrictive enum.
export const KAKINADA_AREAS: string[] = [
  'Bhanugudi Junction', 'Suryarao Peta', 'Rama Rao Peta', 'Ramakrishna Rao Peta', 'Gandhi Nagar',
  'Ashok Nagar', 'Main Road', 'Cinema Road', 'Temple Street', 'Big Market Street',
  'Municipal Market Area', 'Railway Station Road', 'Kondayya Palem', 'Pratap Nagar', 'G.O. Colony',
  'Pallamraju Nagar', 'Srinagar', 'Revenue Colony', 'Sarpavaram', 'Vakalapudi',
  'Valasapakala', 'Ramanayyapeta', 'Sasikanth Nagar', 'Venkat Nagar', 'Vidyuth Nagar',
  'Vidya Nagar', 'Lalitha Nagar', 'Nagamalli Thota', 'Jayendra Nagar', 'Siddhartha Nagar',
  'Suresh Nagar', 'Narasanna Nagar', 'Ranga Rao Nagar', 'Krishna Nagar', 'Balaji Nagar',
  'Shanti Nagar', 'Sundar Nagar', 'Rajeshwari Nagar', 'Rayudupalem', 'Indrapalem',
  'Madhavapatnam', 'Gudari Gunta', 'Bank Colony', 'SBI Officers Colony', 'SBI Employees Colony',
  'RTC Colony', 'Teachers Colony', 'FCI Colony', 'APIIC Colony', 'Income Tax Colony',
  'Padma Nagar', 'Maruti Nagar', 'Ayodhya Nagar', 'Dwaraka Nagar', 'Srinivasa Nagar',
  'Venkateswara Nagar', 'Lal Bahadur Nagar', 'Santhosh Nagar', 'Jagannaickpur', 'Jagannadhapuram',
  'Suryanarayanapuram', 'Satyanarayanapuram', 'Lankadavaripeta', 'Burma Colony', 'Turangi',
  'Auto Nagar', 'Kummari Veedhi', 'Puramvari Street', 'Rellipeta', 'Thopipeta',
  'Mallikarjuna Peta', 'Settibalija Peta', 'Gollapeta', 'Seshabgalli', 'Vishnalayam Area',
  'Ramalayam Area', '3 APSP', 'G.P.T. Colony', 'Police Quarters', 'Anjaneya Nagar',
  'Rama Krishna Nagar', 'Suryarao Peta Extension', 'J. Rama Rao Peta', 'Boat Club Area', 'NFCL Road Area',
  'ADB Road Area', 'Chidiga', 'Ganganapalle', 'Kovvada', 'Kovvuru',
  'Nemam', 'Panduru', 'Penumarthi', 'Repuru', 'Thammavaram',
  'Thimmapuram', 'Penuguduru', 'Karapa', 'Velangi', 'Chollangi',
  'Koringa', 'Uppada', 'Komaragiri', 'Vakatippa', 'Ponnada',
  'Balaji Cheruvu', 'Santhi Nagar', 'Vidyut Nagar', 'Rajendra Nagar', 'Subhadra Nagar',
  'Sambamurthy Nagar', 'Mehar Nagar', 'Postal Colony', 'Dairy Farm Centre', 'Collectorate Area',
  'RTO Office Area', 'District Court Area', 'Government General Hospital Area', 'RTC Complex',
  'Kakinada Town Railway Station Area', 'Kakinada Port Railway Station Area', 'Kakinada Port Area',
  'Fishing Harbour', 'Beach Road', 'NTR Beach Area', 'JNTU Kakinada Area', 'Atchampeta Junction',
  'Turangi Road', 'Industrial Area', 'Medaline',
];

export function toServicePayload(service: ServiceRequest): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    ...service,
    serviceNo: service.serviceNo || null,
    area: service.area || null,
    modelNumber: service.modelNumber || null,
    technicianId1: service.technicianId1 || null,
    technicianId2: service.technicianId2 || null,
    invoiceDate: service.invoiceDate || null,
    attendedDate: service.attendedDate || null,
    notes: service.notes || null,
  };
  delete payload.serialNo;
  delete payload.createdById;
  delete payload.createdByName;
  delete payload.createdAt;
  delete payload.updatedById;
  delete payload.updatedByName;
  delete payload.updatedAt;
  return payload;
}

export function technicianOptions(
  technicians: ServiceTechnician[], assignedId: string | null | undefined,
  assignedName: string | null | undefined, excludedId: string,
): { id: string; label: string }[] {
  const options = technicians
    .filter((tech) => tech.id !== excludedId && (tech.status === 'active' || tech.id === assignedId))
    .sort((left, right) => (left.empId ?? '').localeCompare(right.empId ?? '', undefined, { numeric: true }))
    .map((tech) => ({
      id: tech.id,
      label: `${tech.name}${tech.status === 'inactive' ? ' (Inactive)' : ''}${tech.phone ? ` · ${tech.phone}` : ''}`,
    }));
  if (assignedId && assignedId !== excludedId && !technicians.some((tech) => tech.id === assignedId)) {
    options.unshift({ id: assignedId, label: `${assignedName || 'Technician'} (Unavailable)` });
  }
  return options;
}

export function technicianName(
  id: string, assignedId: string | null | undefined, assignedName: string | null | undefined,
  technicians: ServiceTechnician[],
): string {
  if (id === (assignedId ?? '') && assignedName != null) return assignedName;
  return technicians.find((tech) => tech.id === id)?.name ?? '';
}

export async function loadServiceData(client: SupabaseClient): Promise<{
  services?: ServiceRequest[];
  technicians?: ServiceTechnician[];
  error?: string;
}> {
  async function loadAllServices(): Promise<ServiceRequest[]> {
    const rows: ServiceRequest[] = [];
    const pageSize = 1000;
    for (let offset = 0; ; offset += pageSize) {
      const { data, error } = await client.from('services').select('*').range(offset, offset + pageSize - 1);
      if (error) throw error;
      const page = (data ?? []) as ServiceRequest[];
      rows.push(...page);
      if (page.length < pageSize) return rows;
    }
  }

  const [services, technicians] = await Promise.allSettled([
    loadAllServices(),
    client.from('employees').select('id,empId,name,phone,status')
      .in('role', ['technician', 'helper']),
  ]);
  const errors: string[] = [];
  const result: { services?: ServiceRequest[]; technicians?: ServiceTechnician[]; error?: string } = {};
  if (services.status === 'rejected') errors.push(`Services: ${errorMessage(services.reason)}`);
  else result.services = services.value;
  if (technicians.status === 'rejected') errors.push(`Technicians: ${errorMessage(technicians.reason)}`);
  else if (technicians.value.error) errors.push(`Technicians: ${technicians.value.error.message}`);
  else result.technicians = technicians.value.data as ServiceTechnician[];
  if (errors.length) result.error = errors.join(' ');
  return result;
}

export async function deleteServiceRecord(client: SupabaseClient, id: string): Promise<{ success: boolean; error?: string }> {
  try {
    const { data, error } = await client.from('services').delete().eq('id', id).select('id').maybeSingle();
    if (error) return { success: false, error: error.message };
    if (!data) return { success: false, error: 'Service not found or no longer accessible' };
    return { success: true };
  } catch (error) {
    return { success: false, error: errorMessage(error) };
  }
}

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (error && typeof error === 'object' && 'message' in error
    && typeof error.message === 'string') return error.message;
  return 'Service request failed';
}
