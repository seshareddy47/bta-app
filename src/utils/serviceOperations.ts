import type { SupabaseClient } from '@supabase/supabase-js';
import type { Employee, ServiceRequest } from '../types';
import { SERVICE_TOWNS } from './serviceTowns.ts';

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
  coordinatePrecision: 'area' | 'town' | null;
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
  const townCoordinates = new Map(SERVICE_TOWNS.map((town) => [normalizeLocationName(town.name), town]));

  const groups = new Map<string, ServiceAreaGroup>();
  for (const service of services) {
    const townName = service.townVillage?.trim() ?? '';
    const areaName = service.area?.trim() ?? '';
    const key = JSON.stringify([normalizeLocationName(townName), normalizeLocationName(areaName)]);
    let group = groups.get(key);
    if (!group) {
      const areaCoordinate = coordinateByKey.get(key);
      const townCoordinate = townCoordinates.get(normalizeLocationName(townName));
      const coordinate = areaCoordinate ?? townCoordinate;
      group = {
        key,
        town: townName || 'Unknown town',
        area: areaName || 'Unknown area',
        tickets: [],
        coordinates: coordinate
          ? { latitude: coordinate.latitude, longitude: coordinate.longitude }
          : null,
        coordinatePrecision: areaCoordinate ? 'area' : townCoordinate ? 'town' : null,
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
  'APIIC Colony', 'Ashok Nagar', 'Ayodhya Nagar', 'Bank Colony', 'Bapuji Nagar', 'Bhanugudi',
  'Bhaskar Nagar', 'Dolphin Colony', 'Dummulapeta', 'Dwaraka Nagar', 'Gandhi Nagar', 'Ganesh Colony',
  'Gollilapeta', 'Gowri Shankar Peta', 'Jagannadhapuram', 'Jalaripeta', 'J. Ramaraopeta',
  'Kannayakapu Nagar', 'Kotha Kakinada', 'Lakshmi Nagar', 'Mahalakshmi Nagar', 'Medaline',
  'Mehar Nagar', 'Muggupeta', 'Mutha Nagar', 'Nagamalli Thota', 'Padmanabha Nagar', 'Pallamraju Nagar',
  'Parlopeta', 'Police Quarters', 'Postal Colony', 'Pratap Nagar', 'Railway Colony', 'Rajendra Nagar',
  'Ramaraopeta', 'Ramakrishna Rao Peta', 'Ranadeep Nagar', 'Recharlapeta', 'Rellipeta', 'Revenue Colony',
  'RTC Colony', 'Salipeta', 'Sambamurthy Nagar', 'Sanjay Nagar', 'Santhi Nagar', 'Sasikanth Nagar',
  'Settibalija Peta', 'Shivareddy Nagar', 'Srinagar', 'Subhadra Nagar', 'Suryaraopeta', 'Teachers Colony',
  'Thoorpu Peta', 'Venkat Nagar', 'Venkateswara Nagar', 'Vidyut Nagar', 'Yetimoga', 'ADB Road',
  'Beach Road', 'Cinema Road', 'Gokul Street', 'Main Road', 'Market Street', 'Military Road',
  'Narasimha Road', 'NFCL Road', 'Pithapuram Road', 'Revenue Colony Road', 'Samalkot Road',
  'Samalkot–Kakinada Bypass Road', 'Sarpavaram Road', 'Temple Street', 'Tilak Street', 'Toorangi Road',
  'Yanam Road', 'Atchampeta Junction', 'Balaji Cheruvu Centre', 'Bhanugudi Junction', 'Church Square',
  'Dairy Farm Centre', 'Gandhi Centenary Junction', 'Ghati Centre', 'Gold Market', 'Kalpana Bridge Area',
  'Karanamgari Junction', 'Kokila Centre', 'Munsiff Junction', 'Padmapriya Junction', 'Sarpavaram Junction',
  'Three Temples Junction', 'Anchorage Port Area', 'Collectorate Area', 'District Court Area',
  'ESI Hospital Area', 'Fishing Harbour', 'Government General Hospital (GGH) Area', 'Industrial Area',
  'JNTU Kakinada Area', 'Kakinada Deep Water Port', 'Kakinada Port Area', 'Kakinada Port Railway Station Area',
  'Kakinada Town Railway Station Area', 'NFCL Township', 'NTR Beach Area', 'RTC Complex', 'RTO Office Area',
  'Gaigolupadu', 'Madhura Nagar', 'Rayudupalem', 'Swamy Nagar', 'Kakinada SEZ Area', 'Sarpavaram outskirts',
].sort((left, right) => left.localeCompare(right));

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
      .in('role', ['technician', 'helper', 'service']),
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
