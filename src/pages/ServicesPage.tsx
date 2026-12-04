import { useEffect, useState } from 'react';
import { useData } from '../context/DataContext';
import { ServiceTable } from '../components/tables/ServiceTable';
import { AddServiceForm } from '../components/forms/AddServiceForm';
import { ServiceFormHeader } from '../components/ServiceFormHeader';
import { IconService, IconClock, IconCheckCircle } from '../components/Icons';
import { ServiceMapView, ServiceTicketDialog } from '../components/services/ServiceMapView';
import { isUrgentService } from '../utils/serviceOperations';
import type { ServiceRequest } from '../types';

type Tab = 'table' | 'add';

export function ServicesPage() {
  const [tab, setTab] = useState<Tab>('table');
  const [serviceView, setServiceView] = useState<'list' | 'map'>('list');
  const [viewingService, setViewingService] = useState<ServiceRequest | null>(null);
  const [now, setNow] = useState(() => new Date());
  const { services, servicesError, servicesLoading, refreshServices } = useData();

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const open = services.filter((s) => s.status === 'open').length;
  const inProgress = services.filter((s) => s.status === 'in-progress').length;
  const completed = services.filter((s) => s.status === 'completed').length;
  const urgent = services.filter((s) => isUrgentService(s, now)).length;
  const currentViewingService = viewingService
    ? services.find((service) => service.id === viewingService.id) ?? viewingService
    : null;

  return (
    <div className="page-container">
      <div className="page-header">
        <div>
          <h1 className="page-title">Service</h1>
          <p className="page-subtitle">Track customer complaints and service visits</p>
        </div>
        <div className="page-header-actions">
          <button
            className={`btn ${tab === 'add' ? 'btn--primary' : 'btn--secondary'}`}
            onClick={() => setTab((t) => (t === 'add' ? 'table' : 'add'))}
          >
            {tab === 'add' ? '← Back to Table' : '+ Add Service'}
          </button>
        </div>
      </div>

      {tab === 'table' && (
        <div className="service-view-toggle" role="tablist" aria-label="Service records view">
          <button type="button" role="tab" aria-selected={serviceView === 'list'}
            className={`service-view-toggle__button${serviceView === 'list' ? ' service-view-toggle__button--active' : ''}`}
            onClick={() => setServiceView('list')}>List View</button>
          <button type="button" role="tab" aria-selected={serviceView === 'map'}
            className={`service-view-toggle__button${serviceView === 'map' ? ' service-view-toggle__button--active' : ''}`}
            onClick={() => setServiceView('map')}>Map View</button>
        </div>
      )}

      {servicesError && (
        <div className="card" role="alert">
          <p className="form-error">Could not load service data: {servicesError}</p>
          <button className="btn btn--secondary btn--sm" type="button"
            onClick={() => void refreshServices()} disabled={servicesLoading}>
            {servicesLoading ? 'Retrying…' : 'Retry'}
          </button>
        </div>
      )}

      {tab === 'table' && (
        <div className="stats-grid stats-grid--sm">
          <div className="stat-card stat-card--primary">
            <span className="stat-card__icon"><IconService /></span>
            <div>
              <p className="stat-card__label">Total Requests</p>
              <p className="stat-card__value">{services.length}</p>
            </div>
          </div>
          <div className="stat-card stat-card--danger">
            <span className="stat-card__icon"><IconClock /></span>
            <div>
              <p className="stat-card__label">Open</p>
              <p className="stat-card__value">{open}</p>
            </div>
          </div>
          <div className="stat-card stat-card--warning">
            <span className="stat-card__icon"><IconClock /></span>
            <div>
              <p className="stat-card__label">In Progress</p>
              <p className="stat-card__value">{inProgress}</p>
            </div>
          </div>
          <div className="stat-card stat-card--success">
            <span className="stat-card__icon"><IconCheckCircle /></span>
            <div>
              <p className="stat-card__label">Completed</p>
              <p className="stat-card__value">{completed}</p>
            </div>
          </div>
          {urgent > 0 && (
            <div className="stat-card stat-card--danger">
              <span className="stat-card__icon"><IconClock /></span>
              <div>
                <p className="stat-card__label">Urgent</p>
                <p className="stat-card__value">{urgent}</p>
              </div>
            </div>
          )}
        </div>
      )}

      <div className="service-view-pane" hidden={tab === 'add' || serviceView !== 'list'}>
        <ServiceTable />
      </div>

      <div className="service-view-pane" hidden={tab === 'add' || serviceView !== 'map'}>
        <div className="card">
          <ServiceMapView active={tab === 'table' && serviceView === 'map'}
            onViewTicket={setViewingService} />
        </div>
      </div>

      {tab === 'add' && (
        <div className="card">
          <ServiceFormHeader />
          <div className="card__body">
            <AddServiceForm onClose={() => setTab('table')} />
          </div>
        </div>
      )}

      {currentViewingService && (
        <ServiceTicketDialog
          service={currentViewingService}
          onClose={() => setViewingService(null)}
        />
      )}
    </div>
  );
}
