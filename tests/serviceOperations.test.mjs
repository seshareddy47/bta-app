import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { deleteServiceRecord, groupServicesByArea, hasValidCoordinates, isUrgentService, KAKINADA_AREAS, loadServiceData, technicianName, technicianOptions, toServicePayload } from '../src/utils/serviceOperations.ts';

test('urgent services are only open requests more than five calendar days old', () => {
  const now = new Date(2026, 11, 4, 1);
  const service = (status, complaintDate) => ({ status, complaintDate });
  assert.equal(isUrgentService(service('open', '2026-11-29'), now), false);
  assert.equal(isUrgentService(service('open', '2026-11-28'), now), true);
  assert.equal(isUrgentService(service('open', '2026-11-30'), now), false);
  assert.equal(isUrgentService(service('open', '2026-12-05'), now), false);
  assert.equal(isUrgentService(service('in-progress', '2026-11-01'), now), false);
  assert.equal(isUrgentService(service('completed', '2026-11-01'), now), false);
  assert.equal(isUrgentService(service('cancelled', '2026-11-01'), now), false);
  assert.equal(isUrgentService(service('urgent', '2026-11-01'), now), false);
  assert.equal(isUrgentService(service('open', '2026-02-30'), now), false);
  assert.equal(isUrgentService(service('open', ''), now), false);
});

test('service payload preserves notes and technicians without sending serial or audit fields', () => {
  const payload = toServicePayload({
    id: 'one', serialNo: 'SN-1', serviceNo: '', area: '', modelNumber: '',
    technicianId1: 't1', technicianName1: 'First', technicianId2: 't2', technicianName2: 'Second',
    invoiceDate: '', attendedDate: '', notes: 'Existing notes', status: 'urgent',
    createdByName: 'Creator', updatedAt: '2026-01-01',
  });
  assert.equal(payload.serviceNo, null);
  assert.equal(payload.notes, 'Existing notes');
  assert.equal(payload.technicianId2, 't2');
  assert.equal(payload.technicianName2, 'Second');
  assert.equal(payload.status, 'urgent');
  assert.equal('serialNo' in payload, false);
  assert.equal('updatedAt' in payload, false);
  assert.equal('createdByName' in payload, false);
});

test('service payload retains the general service complaint type', () => {
  const payload = toServicePayload({ complaintType: 'general-service' });
  assert.equal(payload.complaintType, 'general-service');
});

test('only assigned inactive technicians remain selectable and retain their stored names', () => {
  const technicians = [
    { id: 'one', empId: 'EMP001', name: 'Renamed', phone: '+91 9000000001', status: 'inactive' },
    { id: 'two', empId: 'EMP002', name: 'Other inactive', phone: '+91 9000000002', status: 'inactive' },
    { id: 'three', empId: 'EMP003', name: 'Active', phone: '+91 9000000003', status: 'active' },
  ];
  assert.deepEqual(technicianOptions(technicians, 'one', 'Original', ''), [
    { id: 'one', label: 'Renamed (Inactive) · +91 9000000001' },
    { id: 'three', label: 'Active · +91 9000000003' },
  ]);
  assert.equal(technicianName('one', 'one', 'Original', technicians), 'Original');
  assert.equal(technicianName('', 'one', 'Original', technicians), '');
  assert.equal(technicianName('three', 'one', 'Original', technicians), 'Active');
  assert.deepEqual(technicianOptions([], 'one', 'Original', ''), [
    { id: 'one', label: 'Original (Unavailable)' },
  ]);
  assert.deepEqual(technicianOptions(technicians, 'one', 'Original', 'one'), [
    { id: 'three', label: 'Active · +91 9000000003' },
  ]);
});

function clientForLoad(serviceResult, technicianResult, roleFilter = []) {
  return {
    from(table) {
      return table === 'services'
        ? { select: () => ({ range: () => serviceResult }) }
        : { select: () => ({ in: (column, values) => {
          roleFilter.push([column, values]);
          return technicianResult;
        } }) };
    },
  };
}

test('service grouping normalizes town and area while keeping same-named areas in different towns separate', () => {
  const tickets = [
    { id: 'one', townVillage: ' Kakinada ', area: 'Sarpavaram' },
    { id: 'two', townVillage: 'kakinada', area: ' sarpavaram ' },
    { id: 'three', townVillage: 'Other town', area: 'Sarpavaram' },
    { id: 'four', townVillage: '', area: null },
  ];
  const groups = groupServicesByArea(tickets, [
    { town: 'KAKINADA', area: 'sarpavaram ', latitude: 16.9, longitude: 82.2 },
    { town: 'Other town', area: 'Sarpavaram', latitude: 91, longitude: 82.2 },
  ]);

  assert.equal(groups.length, 3);
  assert.equal(groups.find((group) => group.town === 'Kakinada').tickets.length, 2);
  assert.deepEqual(groups.find((group) => group.town === 'Kakinada').coordinates,
    { latitude: 16.9, longitude: 82.2 });
  assert.equal(groups.find((group) => group.town === 'Other town').coordinates, null);
  assert.equal(groups.find((group) => group.town === 'Unknown town').area, 'Unknown area');
  assert.equal(groups.reduce((count, group) => count + group.tickets.length, 0), tickets.length);
});

test('service map uses supplied town coordinates as a fallback without replacing area coordinates', () => {
  const groups = groupServicesByArea([
    { id: 'one', townVillage: ' Samalkot ', area: '' },
    { id: 'two', townVillage: 'samalkot', area: 'Custom area' },
    { id: 'three', townVillage: 'Samalkot', area: 'Mapped area' },
    { id: 'four', townVillage: 'Unknown', area: '' },
  ], [
    { town: 'Samalkot', area: 'Mapped area', latitude: 17.1, longitude: 82.1 },
  ]);
  assert.deepEqual(groups[0].coordinates, { latitude: 17.050885, longitude: 82.171074 });
  assert.equal(groups[0].coordinatePrecision, 'town');
  assert.deepEqual(groups[1].coordinates, groups[0].coordinates);
  assert.equal(groups[1].coordinatePrecision, 'town');
  assert.deepEqual(groups[2].coordinates, { latitude: 17.1, longitude: 82.1 });
  assert.equal(groups[2].coordinatePrecision, 'area');
  assert.equal(groups[3].coordinates, null);
  assert.equal(groups[3].coordinatePrecision, null);
});

test('supplied Kakinada coordinates match selectable areas and map service records', () => {
  const migration = readFileSync(new URL('../supabase/migrations/0011_kakinada_locality_coordinates.sql', import.meta.url), 'utf8');
  const coordinates = [...migration.matchAll(/\('Kakinada', '([^']+)', ([0-9.]+), ([0-9.]+)\)/g)]
    .map(([, area, latitude, longitude]) => ({ town: 'Kakinada', area, latitude: Number(latitude), longitude: Number(longitude) }));
  assert.equal(coordinates.length, 112);
  assert.equal(new Set(coordinates.map(({ area }) => area)).size, 112);
  assert.ok(coordinates.every(({ latitude, longitude }) => hasValidCoordinates(latitude, longitude)));
  assert.deepEqual([...KAKINADA_AREAS].sort(), coordinates.map(({ area }) => area).sort());
  assert.equal(new Set(KAKINADA_AREAS).size, KAKINADA_AREAS.length);

  const [mainRoad, pratapNagar] = groupServicesByArea([
    { id: 'one', townVillage: ' kakinada ', area: 'main road' },
    { id: 'two', townVillage: 'Kakinada', area: 'Pratap Nagar' },
  ], coordinates);
  assert.deepEqual(mainRoad.coordinates, { latitude: 16.951389, longitude: 82.234167 });
  assert.deepEqual(pratapNagar.coordinates, { latitude: 16.973170, longitude: 82.220670 });
  assert.equal(mainRoad.coordinatePrecision, 'area');
});

test('coordinate validation rejects non-finite and out-of-range values', () => {
  assert.equal(hasValidCoordinates(16.9, 82.2), true);
  assert.equal(hasValidCoordinates(90.1, 82.2), false);
  assert.equal(hasValidCoordinates(16.9, Number.NaN), false);
});

test('service loading succeeds independently of a technician query failure', async () => {
  const roleFilter = [];
  const result = await loadServiceData(clientForLoad(
    Promise.resolve({ data: [{ id: 'one' }], error: null }),
    Promise.reject(new Error('technicians unavailable')),
    roleFilter,
  ));
  assert.deepEqual(result.services, [{ id: 'one' }]);
  assert.match(result.error, /technicians unavailable/);
  assert.deepEqual(roleFilter, [['role', ['technician', 'helper', 'service']]]);
});

test('service load failure is distinct from an empty successful result and can be retried', async () => {
  const technicians = Promise.resolve({ data: [], error: null });
  const failed = await loadServiceData(clientForLoad(
    Promise.resolve({ data: null, error: { message: 'connection failed' } }), technicians,
  ));
  assert.equal(failed.services, undefined);
  assert.match(failed.error, /connection failed/);
  const retried = await loadServiceData(clientForLoad(
    Promise.resolve({ data: [], error: null }), technicians,
  ));
  assert.deepEqual(retried.services, []);
  assert.equal(retried.error, undefined);
});

test('service loading paginates records beyond the Supabase page size', async () => {
  const firstPage = Array.from({ length: 1000 }, (_, index) => ({ id: `ticket-${index}` }));
  const secondPage = [{ id: 'ticket-1000' }];
  const ranges = [];
  const client = {
    from(table) {
      if (table === 'employees') return { select: () => ({ in: async () => ({ data: [], error: null }) }) };
      return {
        select: () => ({ range: async (start, end) => {
          ranges.push([start, end]);
          return { data: start === 0 ? firstPage : secondPage, error: null };
        } }),
      };
    },
  };

  const result = await loadServiceData(client);
  assert.equal(result.services.length, 1001);
  assert.deepEqual(ranges, [[0, 999], [1000, 1999]]);
});

function clientForDelete(result, calls) {
  return {
    from(table) {
      calls.push(['from', table]);
      return {
        delete() {
          calls.push(['delete']);
          return {
            eq(column, value) {
              calls.push(['eq', column, value]);
              return { select: (fields) => {
                calls.push(['select', fields]);
                return { maybeSingle: () => result };
              } };
            },
          };
        },
      };
    },
  };
}

test('delete executes for the immutable id and requires a returned row', async () => {
  const calls = [];
  const result = await deleteServiceRecord(clientForDelete(
    Promise.resolve({ data: { id: 'service-id' }, error: null }), calls,
  ), 'service-id');
  assert.deepEqual(result, { success: true });
  assert.deepEqual(calls, [['from', 'services'], ['delete'], ['eq', 'id', 'service-id'], ['select', 'id']]);
});

test('delete reports errors and missing rows instead of success', async () => {
  for (const response of [
    Promise.resolve({ data: null, error: { message: 'delete denied' } }),
    Promise.resolve({ data: null, error: null }),
    Promise.reject(new Error('offline')),
  ]) {
    const result = await deleteServiceRecord(clientForDelete(response, []), 'service-id');
    assert.equal(result.success, false);
    assert.ok(result.error);
  }
});

test('confirmed deletion stays deleted on reload; a failed deletion leaves the record', async () => {
  let rows = [{ id: 'one' }, { id: 'two' }];
  const client = {
    from(table) {
      if (table === 'employees') return { select: () => ({ in: async () => ({ data: [], error: null }) }) };
      return {
        select: () => ({ range: async () => ({ data: [...rows], error: null }) }),
        delete: () => ({ eq: (_column, id) => ({ select: () => ({ maybeSingle: async () => {
          if (id === 'two') return { data: null, error: { message: 'denied' } };
          rows = rows.filter((row) => row.id !== id);
          return { data: { id }, error: null };
        } }) }) }),
      };
    },
  };
  assert.equal((await deleteServiceRecord(client, 'one')).success, true);
  assert.equal((await deleteServiceRecord(client, 'two')).success, false);
  assert.deepEqual((await loadServiceData(client)).services, [{ id: 'two' }]);
});
