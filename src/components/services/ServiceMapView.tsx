import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { divIcon } from 'leaflet';
import { MapContainer, Marker, Popup, TileLayer, Tooltip, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { useData } from '../../context/DataContext';
import { supabase } from '../../lib/supabaseClient';
import { formatDate } from '../../utils/helpers';
import { COMPLAINT_TYPE_LABELS } from '../../utils/complaintTypes';
import {
  ACTIVE_SERVICE_STATUSES,
  groupServicesByArea,
  normalizeLocationName,
  type ServiceAreaCoordinates,
  type ServiceAreaGroup,
} from '../../utils/serviceOperations';
import type { ServiceRequest, ServiceStatus } from '../../types';
import { CustomSelect, type SelectOption } from '../CustomSelect';
import { AddServiceForm } from '../forms/AddServiceForm';
import { Modal } from '../Modal';
import { ServiceFormHeader } from '../ServiceFormHeader';
import {
  buildTechnicianWhatsAppUrl,
  generateTechnicianWhatsAppBatchMessage,
  generateTechnicianWhatsAppMessage,
  openTechnicianWhatsApp,
  normalizeIndianPhoneNumber,
} from '../../utils/whatsapp';

const KAKINADA_CENTER: [number, number] = [16.9891, 82.2475];
const LOCATION_MISSING = JSON.stringify(null);
const UNASSIGNED_TECHNICIAN = '__unassigned__';

const STATUS_LABELS: Record<ServiceStatus, string> = {
  open: 'Open',
  'in-progress': 'In Progress',
  completed: 'Completed',
  cancelled: 'Cancelled',
  urgent: 'Urgent',
};

interface Props {
  active: boolean;
  onViewTicket: (service: ServiceRequest) => void;
}

function locationToken(value: string | null | undefined): string {
  const normalized = normalizeLocationName(value);
  return JSON.stringify(normalized || null);
}

function locationOptions(values: (string | null | undefined)[], allLabel: string): SelectOption[] {
  const labels = new Map<string, string>();
  for (const value of values) {
    const token = locationToken(value);
    if (!labels.has(token)) labels.set(token, value?.trim() || (token === LOCATION_MISSING ? 'Unknown' : ''));
  }
  return [
    { value: 'all', label: allLabel },
    ...[...labels.entries()]
      .filter(([token]) => token !== '""')
      .sort((left, right) => left[1].localeCompare(right[1]))
      .map(([value, label]) => ({ value, label })),
  ];
}

function technicianName(service: ServiceRequest, slot: 1 | 2, technicians: { id: string; name: string }[]) {
  const storedName = slot === 1 ? service.technicianName1 : service.technicianName2;
  if (storedName?.trim()) return storedName.trim();
  const id = slot === 1 ? service.technicianId1 : service.technicianId2;
  if (!id) return '';
  return technicians.find((technician) => technician.id === id)?.name ?? 'Assigned technician';
}

function assignedTechnicianNames(service: ServiceRequest, technicians: { id: string; name: string }[]) {
  return [...new Set([
    technicianName(service, 1, technicians),
    technicianName(service, 2, technicians),
  ].filter(Boolean))];
}

function ticketDate(service: ServiceRequest) {
  const date = service.createdAt || service.complaintDate;
  return date ? formatDate(date) : '—';
}

function MapViewport({ groups, active }: { groups: ServiceAreaGroup[]; active: boolean }) {
  const map = useMap();

  useEffect(() => {
    if (!active) return;
    const frame = window.requestAnimationFrame(() => {
      map.invalidateSize({ pan: false });
      const points = groups.flatMap((group) => group.coordinates
        ? [[group.coordinates.latitude, group.coordinates.longitude] as [number, number]]
        : []);
      if (points.length > 1) map.fitBounds(points, { padding: [36, 36], maxZoom: 13 });
      else if (points.length === 1) map.setView(points[0], 13);
      else map.setView(KAKINADA_CENTER, 11);
    });
    return () => window.cancelAnimationFrame(frame);
  }, [active, groups, map]);

  return null;
}

export function ServiceMapView({ active, onViewTicket }: Props) {
  const { services, serviceTechnicians, servicesLoading, servicesError, refreshServices } = useData();
  const [coordinates, setCoordinates] = useState<ServiceAreaCoordinates[]>([]);
  const [coordinatesLoading, setCoordinatesLoading] = useState(true);
  const [coordinatesError, setCoordinatesError] = useState<string | null>(null);
  const [tileError, setTileError] = useState(false);
  const [townFilter, setTownFilter] = useState('all');
  const [areaFilter, setAreaFilter] = useState('all');
  const [technicianFilter, setTechnicianFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [batchGroup, setBatchGroup] = useState<ServiceAreaGroup | null>(null);

  const loadCoordinates = useCallback(async () => {
    setCoordinatesLoading(true);
    setCoordinatesError(null);
    try {
      const { data, error } = await supabase
        .from('service_areas')
        .select('town,area,latitude,longitude');
      if (error) throw error;
      setCoordinates((data ?? []) as ServiceAreaCoordinates[]);
    } catch (error) {
      setCoordinates([]);
      setCoordinatesError(error instanceof Error
        ? error.message
        : 'Area coordinates could not be loaded');
    } finally {
      setCoordinatesLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (!cancelled) void loadCoordinates();
    });
    return () => { cancelled = true; };
  }, [loadCoordinates]);

  useEffect(() => {
    if (active) void refreshServices();
  }, [active, refreshServices]);

  useEffect(() => {
    if (!active) return;
    function refreshWhenVisible() {
      if (document.visibilityState === 'visible') void refreshServices();
    }
    document.addEventListener('visibilitychange', refreshWhenVisible);
    return () => document.removeEventListener('visibilitychange', refreshWhenVisible);
  }, [active, refreshServices]);

  const activeServices = useMemo(
    () => services.filter((service) => (ACTIVE_SERVICE_STATUSES as readonly string[]).includes(service.status)),
    [services],
  );
  const technicians = useMemo(
    () => serviceTechnicians.map(({ id, name }) => ({ id, name })),
    [serviceTechnicians],
  );
  const statusFilteredServices = useMemo(
    () => activeServices.filter((service) => statusFilter === 'all' || service.status === statusFilter),
    [activeServices, statusFilter],
  );
  const townOptions = useMemo(
    () => locationOptions(statusFilteredServices.map((service) => service.townVillage), 'All towns'),
    [statusFilteredServices],
  );
  const townFilteredServices = useMemo(
    () => statusFilteredServices.filter((service) => townFilter === 'all'
      || locationToken(service.townVillage) === townFilter),
    [statusFilteredServices, townFilter],
  );
  const areaOptions = useMemo(
    () => locationOptions(townFilteredServices.map((service) => service.area), 'All areas'),
    [townFilteredServices],
  );
  const technicianOptions = useMemo(() => {
    const names = new Map<string, string>();
    let hasUnassigned = false;
    for (const service of statusFilteredServices) {
      const namesForTicket = assignedTechnicianNames(service, technicians);
      if (namesForTicket.length === 0) hasUnassigned = true;
      for (const name of namesForTicket) {
        const key = normalizeLocationName(name);
        if (key && !names.has(key)) names.set(key, name);
      }
    }
    const options: SelectOption[] = [
      { value: 'all', label: 'All technicians' },
      ...[...names.entries()].sort((left, right) => left[1].localeCompare(right[1]))
        .map(([key, label]) => ({ value: JSON.stringify(key), label })),
    ];
    if (hasUnassigned) options.push({ value: UNASSIGNED_TECHNICIAN, label: 'Unassigned' });
    return options;
  }, [statusFilteredServices, technicians]);

  const filteredServices = useMemo(() => townFilteredServices
    .filter((service) => areaFilter === 'all' || locationToken(service.area) === areaFilter)
    .filter((service) => {
      if (technicianFilter === 'all') return true;
      const names = assignedTechnicianNames(service, technicians);
      if (technicianFilter === UNASSIGNED_TECHNICIAN) return names.length === 0;
      return names.some((name) => JSON.stringify(normalizeLocationName(name)) === technicianFilter);
    }), [areaFilter, technicianFilter, technicians, townFilteredServices]);

  const groups = useMemo(
    () => groupServicesByArea(filteredServices, coordinates),
    [coordinates, filteredServices],
  );
  const mappedGroups = useMemo(() => groups.filter((group) => group.coordinates), [groups]);
  const markerGroups = useMemo(() => {
    const markers = new Map<string, ServiceAreaGroup[]>();
    for (const group of mappedGroups) {
      if (!group.coordinates) continue;
      const key = JSON.stringify([group.coordinates.latitude, group.coordinates.longitude]);
      const atPosition = markers.get(key) ?? [];
      atPosition.push(group);
      markers.set(key, atPosition);
    }
    return [...markers.entries()];
  }, [mappedGroups]);
  const unmappedGroups = useMemo(() => groups.filter((group) => !group.coordinates), [groups]);
  const townCount = useMemo(() => new Set(groups.map((group) => normalizeLocationName(group.town))).size, [groups]);
  const hasFilters = townFilter !== 'all' || areaFilter !== 'all'
    || technicianFilter !== 'all' || statusFilter !== 'all';

  async function refreshMapData() {
    await Promise.all([refreshServices(), loadCoordinates()]);
  }

  function clearFilters() {
    setTownFilter('all');
    setAreaFilter('all');
    setTechnicianFilter('all');
    setStatusFilter('all');
  }

  return (
    <section className="service-map" aria-label="Area-wise service ticket map">
      <div className="service-map__toolbar">
        <div>
          <h2 className="service-map__title">Active Service Tickets</h2>
          <p className="service-map__subtitle">Grouped by town and service area</p>
        </div>
        <button className="btn btn--secondary" type="button" onClick={() => void refreshMapData()}
          disabled={servicesLoading || coordinatesLoading}>
          {servicesLoading || coordinatesLoading ? 'Refreshing…' : 'Refresh'}
        </button>
      </div>

      <div className="service-map__filters" aria-label="Map filters">
        <div className="form-group">
          <label className="form-label" id="service-map-town-label">Town</label>
          <CustomSelect id="service-map-town" labelledBy="service-map-town-label" value={townFilter}
            onChange={(value) => { setTownFilter(value); setAreaFilter('all'); }} options={townOptions} />
        </div>
        <div className="form-group">
          <label className="form-label" id="service-map-area-label">Area</label>
          <CustomSelect id="service-map-area" labelledBy="service-map-area-label" value={areaFilter}
            onChange={setAreaFilter} options={areaOptions} />
        </div>
        <div className="form-group">
          <label className="form-label" id="service-map-technician-label">Assigned Technician</label>
          <CustomSelect id="service-map-technician" labelledBy="service-map-technician-label"
            value={technicianFilter} onChange={setTechnicianFilter} options={technicianOptions} />
        </div>
        <div className="form-group">
          <label className="form-label" id="service-map-status-label">Status</label>
          <CustomSelect id="service-map-status" labelledBy="service-map-status-label"
            value={statusFilter} onChange={setStatusFilter}
            options={[
              { value: 'all', label: 'All active statuses' },
              ...ACTIVE_SERVICE_STATUSES.map((status) => ({ value: status, label: STATUS_LABELS[status] })),
            ]} />
        </div>
        <button className="btn btn--secondary service-map__clear" type="button" onClick={clearFilters}
          disabled={!hasFilters}>Clear filters</button>
      </div>

      {servicesError && <div className="service-map__notice" role="alert">
        Service data could not be refreshed: {servicesError}
      </div>}
      {coordinatesError && <div className="service-map__notice" role="status">
        Area coordinates are unavailable. Supplied town locations can still be shown approximately; other tickets will remain unmapped.
      </div>}
      {tileError && <div className="service-map__notice" role="alert">
        OpenStreetMap tiles could not be loaded. Check your connection and refresh the map.
      </div>}

      <div className="service-map__summary">
        <SummaryItem label="Open Tickets" value={filteredServices.length} />
        <SummaryItem label="Areas With Tickets" value={groups.length} />
        <SummaryItem label="Towns With Tickets" value={townCount} />
        <SummaryItem label="Unmapped Areas" value={unmappedGroups.length} />
      </div>

      <div className="service-map__canvas" aria-label="Map of active service ticket areas">
        <MapContainer center={KAKINADA_CENTER} zoom={11} scrollWheelZoom className="service-map__leaflet">
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            eventHandlers={{ tileerror: () => setTileError(true), load: () => setTileError(false) }}
          />
          <MapViewport groups={mappedGroups} active={active} />
          {markerGroups.map(([key, atPosition]) => (
            <Marker key={key} position={[atPosition[0].coordinates!.latitude, atPosition[0].coordinates!.longitude]}
              icon={divIcon({
                className: 'service-map__marker-icon',
                html: `<span class="service-map__marker-count">${atPosition.reduce((count, group) => count + group.tickets.length, 0)}</span>`,
                iconSize: [42, 42],
                iconAnchor: [21, 21],
              })}
              title={atPosition.map((group) => `${group.area}, ${group.town}`).join('; ')}
              eventHandlers={{ click: (event) => event.target.openPopup() }}>
              <Tooltip direction="top" offset={[0, -18]}>
                {atPosition.map((group) => `${group.area}, ${group.town}${group.coordinatePrecision === 'town' ? ' (approximate town location)' : ''}`).join('; ')}
              </Tooltip>
              <Popup className="service-map__popup" autoClose closeOnClick>
                <div className="service-map__popup-content">
                  {atPosition.map((group) => <div key={group.key}>
                  <div className="service-map__popup-heading">
                    <strong>{group.area}</strong>
                    <span>{group.town}</span>
                    {group.coordinatePrecision === 'town' && <span>Approximate town location</span>}
                    <span>{group.tickets.length} active {group.tickets.length === 1 ? 'ticket' : 'tickets'}</span>
                    <button className="btn btn--primary btn--sm" type="button"
                      onClick={(event) => {
                        event.stopPropagation();
                        setBatchGroup(group);
                      }}>
                      Send all tickets in area
                    </button>
                  </div>
                  <div className="service-map__ticket-list">
                    {group.tickets.map((service) => (
                      <article className="service-map__ticket" key={service.id}>
                        <div className="service-map__ticket-heading">
                          <strong>{service.serviceNo || service.serialNo || 'Service ticket'}</strong>
                          <span className={`badge ${service.status === 'urgent' ? 'badge--danger' : service.status === 'in-progress' ? 'badge--warning' : 'badge--primary'}`}>
                            {STATUS_LABELS[service.status] ?? service.status}
                          </span>
                        </div>
                        <span>{service.customerName || 'Customer not recorded'}</span>
                        <span>{COMPLAINT_TYPE_LABELS[service.complaintType] ?? service.complaintType}</span>
                        {service.notes && <span className="service-map__ticket-notes">{service.notes}</span>}
                        <span>Technician: {assignedTechnicianNames(service, technicians).join(', ') || 'Unassigned'}</span>
                        <span>Created: {ticketDate(service)}</span>
                        <button className="btn btn--secondary btn--sm" type="button"
                          onClick={() => onViewTicket(service)}>View Ticket</button>
                      </article>
                    ))}
                  </div>
                  </div>)}
                </div>
              </Popup>
            </Marker>
          ))}
        </MapContainer>
        {filteredServices.length === 0 && !servicesLoading && (
          <div className="service-map__empty" role="status">
            <strong>{activeServices.length === 0 ? 'No active service tickets' : 'No tickets match these filters'}</strong>
            <span>{activeServices.length === 0 ? 'New open, in-progress, or urgent services will appear here.' : 'Clear or adjust filters to see other areas.'}</span>
          </div>
        )}
        {filteredServices.length > 0 && mappedGroups.length === 0 && (
          <div className="service-map__empty service-map__empty--compact" role="status">
            <strong>No mapped areas to place on the map</strong>
            <span>Tickets are listed below until verified coordinates are added.</span>
          </div>
        )}
        {servicesLoading && services.length === 0 && (
          <div className="service-map__loading" role="status">Loading service tickets…</div>
        )}
      </div>

      {unmappedGroups.length > 0 && (
        <section className="service-map__unmapped" aria-labelledby="service-map-unmapped-title">
          <div className="service-map__unmapped-heading">
            <h3 id="service-map-unmapped-title">Unmapped Areas</h3>
            <span>{unmappedGroups.length} {unmappedGroups.length === 1 ? 'area' : 'areas'}</span>
          </div>
          <div className="service-map__unmapped-list">
            {unmappedGroups.map((group) => (
              <div className="service-map__unmapped-row" key={group.key}>
                <div>
                  <strong>{group.area}</strong>
                  <span>{group.town}</span>
                </div>
                <span className="badge badge--warning">{group.tickets.length} active</span>
              </div>
            ))}
          </div>
        </section>
      )}

      {coordinatesLoading && <span className="service-map__sr-only" role="status">Loading area coordinates…</span>}
      {batchGroup && (
        <ServiceAreaBatchDialog group={batchGroup} onClose={() => setBatchGroup(null)} />
      )}
    </section>
  );
}

function SummaryItem({ label, value }: { label: string; value: number }) {
  return (
    <div className="service-map__summary-item">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function ServiceAreaBatchDialog({ group, onClose }: { group: ServiceAreaGroup; onClose: () => void }) {
  const {
    services, serviceTechnicians, assignServiceTechnician, recordServiceWhatsAppHandoff,
  } = useData();
  const [technicianId, setTechnicianId] = useState('');
  const [assignAll, setAssignAll] = useState(false);
  const [messagePreview, setMessagePreview] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [retryHandoff, setRetryHandoff] = useState<{ url: string; historyIds: string[] } | null>(null);
  const submissionInFlight = useRef(false);
  const activeTickets = services.filter((service) =>
    (ACTIVE_SERVICE_STATUSES as readonly string[]).includes(service.status)
    && JSON.stringify([
      normalizeLocationName(service.townVillage), normalizeLocationName(service.area),
    ]) === group.key);
  const activeTechnicians = serviceTechnicians.filter((technician) => technician.status === 'active');
  const selectedTechnician = activeTechnicians.find((technician) => technician.id === technicianId);
  const options: SelectOption[] = [
    { value: '', label: 'Select technician' },
    ...activeTechnicians.map((technician) => ({
      value: technician.id,
      label: `${technician.name}${technician.phone ? ` · ${technician.phone}` : ''}`,
    })),
  ];

  function makePreview() {
    setError('');
    setNotice('');
    setRetryHandoff(null);
    if (!selectedTechnician) {
      setError('Select an active technician first.');
      return;
    }
    if (activeTickets.length === 0) {
      setError('There are no active tickets in this area to send.');
      return;
    }
    setMessagePreview(generateTechnicianWhatsAppBatchMessage(
      activeTickets, selectedTechnician, group.area, group.town,
    ));
  }

  async function sendAreaTickets() {
    if (submissionInFlight.current || submitting) return;
    setError('');
    setNotice('');
    if (!selectedTechnician) {
      setError('Select an active technician first.');
      return;
    }
    if (!messagePreview) {
      makePreview();
      setNotice('Review the combined message below, then select Send All in WhatsApp again.');
      return;
    }
    const url = buildTechnicianWhatsAppUrl(selectedTechnician.phone, messagePreview);
    if (!url) {
      setError('The selected technician does not have a valid Indian mobile number.');
      return;
    }
    if (assignAll && !window.confirm(
      `Assign all ${activeTickets.length} active tickets in ${group.area}, ${group.town} to ${selectedTechnician.name}?`,
    )) return;

    submissionInFlight.current = true;
    setSubmitting(true);
    const handoffWindow = window.open('about:blank', '_blank');
    if (handoffWindow) handoffWindow.opener = null;
    const historyIds: string[] = [];
    let assignedCount = 0;
    try {
      if (assignAll) {
        for (const ticket of activeTickets) {
          const result = await assignServiceTechnician(
            ticket.id, selectedTechnician.id, ticket.technicianId1 || null,
          );
          if (!result.success || !result.assignment) {
            handoffWindow?.close();
            setError(`Assigned ${assignedCount} of ${activeTickets.length} tickets. ${result.error ?? 'The remaining tickets were not assigned.'} Refresh the map before retrying.`);
            return;
          }
          assignedCount += 1;
          historyIds.push(result.assignment.history_id);
        }
      }

      setRetryHandoff({ url, historyIds });
      const opened = handoffWindow
        ? openTechnicianWhatsApp(selectedTechnician.phone, messagePreview, handoffWindow)
        : false;
      if (!opened) {
        handoffWindow?.close();
        setNotice(`WhatsApp was blocked. ${assignAll ? `All ${assignedCount} tickets were assigned. ` : ''}Use Retry WhatsApp below; the message has not been sent.`);
        return;
      }

      const handoffs = await Promise.all(historyIds.map((historyId) => recordServiceWhatsAppHandoff(historyId)));
      const failedHandoffs = handoffs.filter((result) => !result.success);
      setNotice(failedHandoffs.length > 0
        ? `WhatsApp opened for ${activeTickets.length} tickets${assignAll ? `; ${assignedCount} assignments saved` : ''}, but ${failedHandoffs.length} handoff record(s) could not be logged. The message has not been sent.`
        : `WhatsApp opened with all ${activeTickets.length} tickets${assignAll ? `; all ${assignedCount} assignments saved` : ''}. The message has not been sent; send it manually in WhatsApp.`);
      if (failedHandoffs.length > 0) setError(failedHandoffs.find((result) => result.error)?.error ?? 'A handoff could not be logged.');
    } catch (sendError) {
      handoffWindow?.close();
      setError(sendError instanceof Error ? sendError.message : 'Could not assign and send the area tickets.');
    } finally {
      submissionInFlight.current = false;
      setSubmitting(false);
    }
  }

  async function retryWhatsApp() {
    if (!retryHandoff) return;
    const opened = window.open(retryHandoff.url, '_blank');
    if (!opened) {
      setError('Your browser blocked WhatsApp again. Allow pop-ups or open the link manually.');
      return;
    }
    opened.opener = null;
    const handoffs = await Promise.all(retryHandoff.historyIds.map((historyId) => recordServiceWhatsAppHandoff(historyId)));
    const failed = handoffs.find((result) => !result.success);
    if (failed) setError(failed.error ?? 'WhatsApp opened, but handoff logging failed.');
    else setError('');
  }

  return (
    <Modal title={`Send Tickets · ${group.area}`} onClose={onClose}>
      <div className="service-area-batch">
        <p className="service-area-batch__summary">
          {activeTickets.length} active {activeTickets.length === 1 ? 'ticket' : 'tickets'} in {group.area}, {group.town}.
          {' '}This includes all tickets in the area, regardless of other map filters.
        </p>
        <div className="service-area-batch__tickets">
          {activeTickets.map((ticket) => (
            <div className="service-area-batch__ticket" key={ticket.id}>
              <strong>{ticket.serviceNo || ticket.serialNo || 'Service ticket'}</strong>
              <span>{ticket.customerName || 'Customer not recorded'}</span>
              <span>{COMPLAINT_TYPE_LABELS[ticket.complaintType] ?? ticket.complaintType}</span>
            </div>
          ))}
          {activeTickets.length === 0 && <p className="form-hint">No active tickets remain in this area.</p>}
        </div>
        <div className="form-group">
          <label className="form-label" id="area-batch-technician-label">Send to Technician / Helper</label>
          <CustomSelect id="area-batch-technician" labelledBy="area-batch-technician-label"
            value={technicianId} placeholder="Select technician or helper"
            onChange={(value) => { setTechnicianId(value); setMessagePreview(''); setError(''); }} options={options} />
          {selectedTechnician?.phone && <span className="form-hint">WhatsApp: {selectedTechnician.phone}</span>}
          {selectedTechnician && !normalizeIndianPhoneNumber(selectedTechnician.phone)
            && <span className="form-error">This employee does not have a valid Indian mobile number.</span>}
        </div>
        <label className="service-area-batch__assign">
          <input type="checkbox" checked={assignAll} onChange={(event) => setAssignAll(event.target.checked)} />
          <span>Assign all active tickets to this technician before opening WhatsApp</span>
        </label>
        <p className="form-hint">WhatsApp opens one combined message. It is not sent automatically.</p>
        <div className="service-assignment__actions">
          <button type="button" className="btn btn--secondary" onClick={makePreview}
            disabled={!selectedTechnician || activeTickets.length === 0 || submitting}>Preview Message</button>
          <button type="button" className="btn btn--primary" onClick={() => void sendAreaTickets()}
            disabled={!selectedTechnician || activeTickets.length === 0 || submitting}>
            {submitting ? 'Processing…' : !messagePreview ? 'Preview to Continue' : assignAll ? 'Assign All & Send' : 'Send All in WhatsApp'}
          </button>
        </div>
        {messagePreview && (
          <label className="form-group service-assignment__preview">
            <span className="form-label">Combined WhatsApp Message</span>
            <textarea className="form-input" rows={12} value={messagePreview} readOnly />
          </label>
        )}
        {error && <p className="form-error" role="alert">{error}</p>}
        {notice && <p className="service-assignment__notice" role="status">{notice}</p>}
        {retryHandoff && (
          <button className="btn btn--secondary service-assignment__retry" type="button" onClick={() => void retryWhatsApp()}>
            Retry WhatsApp
          </button>
        )}
      </div>
    </Modal>
  );
}

export function ServiceTicketDialog({ service, onClose }: { service: ServiceRequest; onClose: () => void }) {
  const {
    serviceTechnicians, assignServiceTechnician, recordServiceWhatsAppHandoff,
  } = useData();
  const [editing, setEditing] = useState(false);
  const [selectedTechnicianOverride, setSelectedTechnicianOverride] = useState<string | null>(null);
  const [reassignMode, setReassignMode] = useState(!service.technicianId1);
  const [messagePreview, setMessagePreview] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [retryHandoff, setRetryHandoff] = useState<{ url: string; historyId: string } | null>(null);
  const submissionInFlight = useRef(false);
  const activeTechnicians = serviceTechnicians.filter((technician) => technician.status === 'active');
  const technicianOptions: SelectOption[] = [
    { value: '', label: 'Select technician' },
    ...activeTechnicians.map((technician) => ({
      value: technician.id,
      label: `${technician.name}${technician.phone ? ` · ${technician.phone}` : ''}`,
    })),
  ];
  const selectedTechnicianId = selectedTechnicianOverride ?? service.technicianId1 ?? '';
  const currentTechnicianName = service.technicianName1
    || activeTechnicians.find((technician) => technician.id === service.technicianId1)?.name
    || (service.technicianId1 ? 'Assigned technician' : 'Unassigned');
  const selectedTechnician = activeTechnicians.find((technician) => technician.id === selectedTechnicianId);

  const fields = [
    ['Ticket Number', service.serviceNo || service.serialNo || '—'],
    ['Customer', service.customerName || '—'],
    ['Mobile', service.mobile || '—'],
    ['Town', service.townVillage?.trim() || 'Unknown town'],
    ['Area', service.area?.trim() || 'Unknown area'],
    ['Service Type', COMPLAINT_TYPE_LABELS[service.complaintType] ?? service.complaintType],
    ['Technician 1', technicianName(service, 1, []) || 'Unassigned'],
    ['Technician 2', technicianName(service, 2, []) || 'Unassigned'],
    ['Status', STATUS_LABELS[service.status] ?? service.status],
    ['Complaint Date', service.complaintDate ? formatDate(service.complaintDate) : '—'],
    ['Created Date', ticketDate(service)],
    ['Complaint / Notes', service.notes || '—'],
  ];

  function previewMessage() {
    setError('');
    setNotice('');
    setRetryHandoff(null);
    if (!selectedTechnician) {
      setError('Select an active technician first.');
      return;
    }
    setMessagePreview(generateTechnicianWhatsAppMessage(service, selectedTechnician));
  }

  async function handleAssignAndOpenWhatsApp() {
    if (submissionInFlight.current || submitting) return;
    setError('');
    setNotice('');
    if (!selectedTechnician) {
      setError('Select an active technician first.');
      return;
    }
    if (!messagePreview) {
      setMessagePreview(generateTechnicianWhatsAppMessage(service, selectedTechnician));
      setNotice('Review the WhatsApp message preview below, then click Assign & Open WhatsApp to continue.');
      return;
    }
    const url = buildTechnicianWhatsAppUrl(selectedTechnician.phone, messagePreview);
    if (service.technicianId1 && selectedTechnician.id !== service.technicianId1
      && !window.confirm(`Reassign this ticket from ${currentTechnicianName} to ${selectedTechnician.name}?`)) {
      return;
    }

    submissionInFlight.current = true;
    setSubmitting(true);
    const handoffWindow = url ? window.open('about:blank', '_blank') : null;
    if (handoffWindow) handoffWindow.opener = null;
    try {
      const result = await assignServiceTechnician(
        service.id, selectedTechnician.id, service.technicianId1 || null,
      );
      if (!result.success || !result.assignment) {
        handoffWindow?.close();
        setError(result.error ?? 'The technician assignment could not be saved.');
        return;
      }

      setReassignMode(false);
      setSelectedTechnicianOverride(null);
      if (!url) {
        setRetryHandoff(null);
        setNotice(`Assignment saved for ${selectedTechnician.name}, but their employee record has no valid Indian mobile number. Update it, refresh service data, then reopen this ticket to use WhatsApp.`);
        return;
      }
      setRetryHandoff({ url, historyId: result.assignment.history_id });
      const opened = handoffWindow
        ? openTechnicianWhatsApp(selectedTechnician.phone, messagePreview, handoffWindow)
        : false;
      if (!opened) {
        handoffWindow?.close();
        setNotice('Assignment saved. Your browser blocked the WhatsApp window; use Retry WhatsApp below. The message has not been sent.');
        return;
      }

      const handoff = await recordServiceWhatsAppHandoff(result.assignment.history_id);
      setNotice(handoff.success
        ? 'Assignment saved and WhatsApp opened. The message has not been sent; send it manually in WhatsApp.'
        : 'Assignment saved and WhatsApp opened, but the handoff could not be logged. The message has not been sent.');
      if (!handoff.success) setError(handoff.error ?? 'WhatsApp handoff logging failed.');
    } catch (assignmentError) {
      handoffWindow?.close();
      setError(assignmentError instanceof Error ? assignmentError.message : 'The technician assignment could not be saved.');
    } finally {
      submissionInFlight.current = false;
      setSubmitting(false);
    }
  }

  async function retryWhatsAppHandoff() {
    if (!retryHandoff) return;
    const result = await recordServiceWhatsAppHandoff(retryHandoff.historyId);
    if (!result.success) setError(result.error ?? 'WhatsApp handoff logging failed.');
  }

  return (
    <Modal title={editing ? 'Edit Service' : 'Service Ticket Details'} onClose={onClose}>
      {editing ? (
        <>
          <ServiceFormHeader service={service} />
          <AddServiceForm editService={service} onClose={onClose} />
        </>
      ) : (
        <>
          <dl className="service-ticket-details">
            {fields.map(([label, value]) => (
              <div className="service-ticket-details__row" key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          <section className="service-assignment" aria-labelledby="service-assignment-title">
            <div className="service-assignment__heading">
              <div>
                <h4 id="service-assignment-title">Technician Assignment</h4>
                <p>Currently assigned to: <strong>{currentTechnicianName}</strong></p>
              </div>
              {service.technicianId1 && (
                <button type="button" className="btn btn--secondary btn--sm"
                  onClick={() => {
                    if (reassignMode) {
                      setReassignMode(false);
                      setSelectedTechnicianOverride(null);
                    } else {
                      setReassignMode(true);
                      setSelectedTechnicianOverride('');
                    }
                    setMessagePreview('');
                    setError('');
                  }}>
                  {reassignMode ? 'Cancel Reassignment' : 'Reassign Technician'}
                </button>
              )}
            </div>

            {reassignMode && (
              <div className="form-group service-assignment__selector">
                <label className="form-label" id="assignment-technician-label">Assign Technician</label>
                <CustomSelect id="assignment-technician" labelledBy="assignment-technician-label"
                  value={selectedTechnicianId} placeholder="Select technician"
                  onChange={(value) => {
                    setSelectedTechnicianOverride(value);
                    setMessagePreview('');
                    setError('');
                  }} options={technicianOptions} />
                {selectedTechnician?.phone && (
                  <span className="form-hint">WhatsApp number: {selectedTechnician.phone}</span>
                )}
                {selectedTechnician && !normalizeIndianPhoneNumber(selectedTechnician.phone)
                  && <span className="form-error">No valid Indian mobile number is available for this technician.</span>}
              </div>
            )}

            <div className="service-assignment__actions">
              <button className="btn btn--secondary" type="button" onClick={previewMessage}
                disabled={!selectedTechnician || submitting}>Preview Message</button>
              <button className="btn btn--primary" type="button" onClick={() => void handleAssignAndOpenWhatsApp()}
                disabled={!selectedTechnician || submitting}>
                {submitting ? 'Assigning…' : !messagePreview
                  ? 'Preview Message to Continue'
                  : selectedTechnician && !normalizeIndianPhoneNumber(selectedTechnician.phone)
                    ? 'Assign Without WhatsApp' : 'Assign & Open WhatsApp'}
              </button>
            </div>

            {messagePreview && (
              <label className="form-group service-assignment__preview">
                <span className="form-label">WhatsApp Message Preview</span>
                <textarea className="form-input" rows={12} value={messagePreview} readOnly />
              </label>
            )}
            {error && <p className="form-error" role="alert">{error}</p>}
            {notice && <p className="service-assignment__notice" role="status">{notice}</p>}
            {retryHandoff && (
              <a className="btn btn--secondary service-assignment__retry" href={retryHandoff.url}
                target="_blank" rel="noopener noreferrer" onClick={() => void retryWhatsAppHandoff()}>
                Retry WhatsApp
              </a>
            )}
          </section>
          <div className="service-ticket-details__actions">
            <button type="button" className="btn btn--secondary" onClick={onClose}>Close</button>
            <button type="button" className="btn btn--primary" onClick={() => setEditing(true)}>Edit Service</button>
          </div>
        </>
      )}
    </Modal>
  );
}