'use strict';

const GOOGLE_MAPS_API_KEY = 'AIzaSyDPPL4h9XctQYKsT-S61r5HyP1M9-mg1Kw';
const GOOGLE_MAPS_MAP_ID = 'DEMO_MAP_ID';
const PICKUP_LOCATION = { lat: 3.608163, lng: 98.712238 };
const PICKUP_NAME = 'Gerbang 1 UNIMED';
const DELIVERY_RATE_PER_KM = 2000;
const MINIMUM_DELIVERY_FEE = 2000;
const DELIVERY_ROUNDING = 500;

(() => {
  const {
    admins, services, sections, itemFields, fieldError, validate, summary, message, chatUrl,
    formatDate, formatMoney, formatDistance, localCode, orderStatus, list, save, get, remove, draft, usingMemory,
  } = KampusOrders;

  const paths = {
    home: '<path d="m3 10 9-7 9 7v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M9 21v-7h6v7"/>',
    plus: '<circle cx="12" cy="12" r="9"/><path d="M12 8v8m-4-4h8"/>',
    list: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V3m6 1V3m-6 7h6m-6 4h6m-6 4h4"/>',
    help: '<circle cx="12" cy="12" r="9"/><path d="M9.3 9.5a2.7 2.7 0 1 1 4.6 1.9c-1.5 1-1.9 1.2-1.9 2.6m0 3h.01"/>',
    chat: '<path d="M21 11.5a8.8 8.8 0 0 1-8.8 8.8 9 9 0 0 1-4-.9L3 21l1.6-5a8.8 8.8 0 1 1 16.4-4.5Z"/><path d="M8 11.5h.01m4 0h.01m4 0h.01"/>',
    pin: '<path d="M19 10c0 5-7 10-7 10S5 15 5 10a7 7 0 1 1 14 0Z"/><circle cx="12" cy="10" r="2.25"/>',
    food: '<path d="M3 11h18a8 8 0 0 1-8 8h-2a8 8 0 0 1-8-8Zm6 8v2h6v-2M8 7c1-1 1-2 0-3m4 3c1-1 1-2 0-3m4 3c1-1 1-2 0-3"/>',
    bag: '<path d="M5 8h14l1.5 12H3.5L5 8Z"/><path d="M9 10V6a3 3 0 1 1 6 0v4"/>',
    box: '<path d="m12 3 8 4v10l-8 4-8-4V7l8-4Z"/><path d="m4 7 8 4 8-4m-8 4v10M8 5l8 4"/>',
    check: '<path d="m5 12 4 4L19 6"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8h.01"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    user: '<circle cx="12" cy="8" r="3.5"/><path d="M5 21v-1a7 7 0 0 1 14 0v1"/>',
    whatsapp: '<path d="M20.7 11.8a8.7 8.7 0 0 1-8.7 8.7 8.7 8.7 0 0 1-3.8-.9L3 21l1.4-5.1a8.7 8.7 0 1 1 16.3-4.1Z"/><path d="M8.7 7.3c-.5.2-.8.9-.8 1.6.1 2.9 3.3 6.1 6.3 6.4.9.1 1.5-.3 1.8-.9l.3-1-2.5-1.3-1 1.1a6.4 6.4 0 0 1-2.8-2.8l.8-.9-1-2.4z"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
    close: '<path d="m6 6 12 12M18 6 6 18"/>',
    menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
    chevron: '<path d="m6 9 6 6 6-6"/>',
    spark: '<path d="M12 2c0 6-4 10-10 10 6 0 10 4 10 10 0-6 4-10 10-10C16 12 12 8 12 2Z" fill="currentColor" stroke="none"/>',
  };

  function icon(name) {
    return `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name]}</svg>`;
  }

  const escape = value => String(value ?? '').replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character]);

  const element = id => document.getElementById(id);
  const page = element('konten');
  const sidebar = element('sidebar');
  const workspace = element('workspace');
  const menu = element('open-menu');
  const backdrop = element('backdrop');
  const mobile = matchMedia('(max-width: 767px)');
  const navigation = [
    ['beranda', 'home', 'Beranda'],
    ['pesan', 'plus', 'Buat Pesanan'],
    ['riwayat', 'list', 'Pesanan Saya'],
    ['bantuan', 'help', 'Bantuan'],
  ];
  let authReturnRoute = '';
  let adminFilter = 'all';
  const proofFiles = new Map();
  const mapPoints = {
    pickup: { label: 'Titik jemput', glyph: 'J', color: '#167553', border: '#104c38' },
    destination: { label: 'Titik antar', glyph: 'A', color: '#b42335', border: '#7c1625' },
  };
  let filter = 'all';
  let toastTimer;
  let drawerOpen = false;
  let warnedAboutStorage = false;
  let mapsPromise;
  let mapsAuthFailed = false;
  let directionsUnavailable = false;

  document.querySelectorAll('[data-icon]').forEach(node => { node.innerHTML = icon(node.dataset.icon); });
  menu.innerHTML = icon('menu');
  element('close-menu').innerHTML = icon('close');

  function go(route) {
    if (location.hash === '#' + route) render();
    else location.hash = route;
  }

  function navigationItems() {
    const auth = KampusDatabase.getAuthState();
    return [
      ...navigation,
      ...(auth.user ? [['akun', 'user', 'Akun']] : [['akun', 'user', 'Masuk / Daftar']]),
      ...(auth.isAdmin ? [['admin', 'list', 'Admin']] : []),
    ];
  }

  function showToast(text) {
    const toast = element('toast');
    clearTimeout(toastTimer);
    toast.hidden = false;
    toast.textContent = text;
    toastTimer = setTimeout(() => { toast.hidden = true; }, 5500);
  }

  function persist(order) {
    if (!save(order) && !warnedAboutStorage) {
      warnedAboutStorage = true;
      showToast('Penyimpanan browser tidak tersedia. Data hanya tersimpan selama halaman ini terbuka.');
    }
  }

  function samePoint(first, second) {
    return first?.lat === second?.lat && first?.lng === second?.lng;
  }

  function deliveryQuote(order) {
    const { point, origin, distanceMeters, fee, pickupName } = order.delivery ?? {};
    if (!Number.isFinite(point?.lat) || !Number.isFinite(point?.lng) ||
        !Number.isFinite(origin?.lat) || !Number.isFinite(origin?.lng) ||
        !Number.isFinite(distanceMeters) || distanceMeters < 0) return null;
    if (order.status !== 'draft' && Number.isFinite(fee)) return { distanceMeters, fee, pickupName };
    const price = distanceMeters / 1000 * DELIVERY_RATE_PER_KM;
    const rounded = Math.round(price / DELIVERY_ROUNDING) * DELIVERY_ROUNDING;
    const minimum = Math.ceil(MINIMUM_DELIVERY_FEE / DELIVERY_ROUNDING) * DELIVERY_ROUNDING;
    const pickup = samePoint(origin, PICKUP_LOCATION) ? PICKUP_NAME : `${origin.lat.toFixed(6)}, ${origin.lng.toFixed(6)}`;
    return { distanceMeters, fee: Math.max(minimum, rounded), pickupName: pickup };
  }

  function loadGoogleMaps() {
    if (!GOOGLE_MAPS_API_KEY) return Promise.reject(new Error('Peta belum dikonfigurasi oleh pengelola KampusKirim.'));
    if (mapsAuthFailed) return Promise.reject(new Error('Google Maps menolak akses. Hubungi admin KampusKirim.'));
    if (!mapsPromise) {
      mapsPromise = new Promise((resolve, reject) => {
        const script = document.createElement('script');
        const params = new URLSearchParams({
          key: GOOGLE_MAPS_API_KEY, v: 'weekly', language: 'id', region: 'ID',
          loading: 'async', callback: 'kampusMapsReady',
        });
        window.kampusMapsReady = () => {
          delete window.kampusMapsReady;
          resolve(window.google.maps);
        };
        window.gm_authFailure = () => {
          mapsAuthFailed = true;
          reject(new Error('Google Maps menolak akses. Hubungi admin KampusKirim.'));
          element('destination-map')?.dispatchEvent(new Event('maps-auth-error'));
        };
        script.onerror = () => {
          delete window.kampusMapsReady;
          script.remove();
          mapsPromise = undefined;
          reject(new Error('Peta gagal dimuat. Periksa koneksi lalu muat ulang halaman.'));
        };
        script.async = true;
        script.src = 'https://maps.googleapis.com/maps/api/js?' + params;
        document.head.append(script);
      });
    }
    return mapsPromise;
  }

  async function roadDistance(maps, origin, destination) {
    const { DirectionsService, Route } = await maps.importLibrary('routes');
    const request = { origin, destination, travelMode: 'DRIVING' };
    if (DirectionsService && !directionsUnavailable) {
      try {
        const directions = await new DirectionsService().route(request);
        return directions.routes?.[0]?.legs?.[0]?.distance?.value;
      } catch (error) {
        const reason = `${error?.code ?? ''} ${error?.message ?? error}`;
        if (!/REQUEST_DENIED|PERMISSION_DENIED|LEGACY_API_NOT_ACTIVATED|LegacyApiNotActivatedMapError/i.test(reason)) throw error;
        // New Cloud projects use Routes API when Directions API (Legacy) is unavailable.
        directionsUnavailable = true;
      }
    }
    const { routes } = await Route.computeRoutes({ ...request, fields: ['distanceMeters'] });
    return routes?.[0]?.distanceMeters;
  }

  function destinationMap() {
    return `<div class="destination-picker">
      <div class="map-point-options" role="group" aria-label="Pilih titik yang akan diubah">
        ${Object.entries(mapPoints).map(([type, point]) => `
          <button class="button map-point-option" id="map-point-${type}" type="button"
            aria-controls="destination-map" aria-pressed="${type === 'destination'}" style="--point-color:${point.color}" disabled>
            <span class="map-point-symbol" aria-hidden="true">${point.glyph}</span>
            <span>${point.label}</span>
          </button>`).join('')}
      </div>
      <p class="map-instructions" id="map-instructions" aria-live="polite">Pilih titik jemput atau antar. Alamat dan ongkir akan terisi otomatis.</p>
      <div class="destination-map" id="destination-map" role="region" aria-label="Peta titik jemput dan antar" aria-describedby="map-instructions"></div>
      <div class="map-actions">
        <button class="button button-outline" type="button" id="use-location" disabled>${icon('pin')} <span id="use-location-label">Gunakan lokasi saya untuk titik antar</span></button>
        <button class="text-button" type="button" id="retry-route" hidden>Hitung ulang rute</button>
      </div>
      <p class="map-status" id="location-status" role="status" hidden></p>
      <p class="map-status" id="route-status" role="status">Memuat peta…</p>
      <p class="map-status" id="address-status" role="status" hidden></p>
    </div>`;
  }

  async function setupDestinationMap(order, form, saveDraft, updateQuote) {
    const canvas = element('destination-map');
    const pointButtons = Object.keys(mapPoints).map(type => [type, element('map-point-' + type)]);
    const instructions = element('map-instructions');
    const locationButton = element('use-location');
    const locationLabel = element('use-location-label');
    const retryButton = element('retry-route');
    const address = element('field-destination');
    const pickupAddress = element('field-pickup');
    const routeStatus = element('route-status');
    const locationStatus = element('location-status');
    const addressStatus = element('address-status');
    let routeRevision = 0;
    let destinationRevision = 0;
    let pickupRevision = 0;
    let locationRevision = 0;
    let activePoint = 'destination';
    let dragging = false;
    let mapAvailable = false;
    const isMapActive = () => form.isConnected && mapAvailable;

    function status(node, text, error = false) {
      node.textContent = text;
      node.hidden = !text;
      node.classList.toggle('map-error', error);
    }

    function clearLocationRequest() {
      locationRevision++;
      locationButton.disabled = !isMapActive();
      status(locationStatus, '');
    }

    function setActivePoint(type) {
      activePoint = type;
      const label = mapPoints[type].label.toLowerCase();
      for (const [point, button] of pointButtons) button.setAttribute('aria-pressed', String(point === type));
      instructions.textContent = `Pilih titik ${label} di peta. Alamat dan ongkir akan diperbarui otomatis.`;
      locationLabel.textContent = 'Gunakan lokasi saya untuk ' + label;
      clearLocationRequest();
    }

    function mapError(text) {
      mapAvailable = false;
      for (const [, button] of pointButtons) button.disabled = true;
      retryButton.hidden = true;
      status(addressStatus, '');
      clearLocationRequest();
      status(routeStatus, text, true);
    }

    canvas.addEventListener('maps-auth-error', () => mapError('Google Maps menolak akses. Hubungi admin KampusKirim.'));

    try {
      const maps = await loadGoogleMaps();
      const [{ Map }, { AdvancedMarkerElement, PinElement }, { Geocoder }] = await Promise.all([
        maps.importLibrary('maps'), maps.importLibrary('marker'), maps.importLibrary('geocoding'),
      ]);
      if (!form.isConnected || mapsAuthFailed) return;

      const savedOrigin = order.delivery?.origin ?? PICKUP_LOCATION;
      const map = new Map(canvas, {
        center: order.delivery?.point ?? savedOrigin, zoom: 15, mapId: GOOGLE_MAPS_MAP_ID,
        mapTypeControl: false, streetViewControl: false, fullscreenControl: false,
      });
      const geocoder = new Geocoder();
      const markers = Object.fromEntries(Object.entries(mapPoints).map(([type, point]) => {
        const pin = new AdvancedMarkerElement({ title: point.glyph + ' · ' + point.label, gmpDraggable: true });
        pin.append(new PinElement({ background: point.color, borderColor: point.border, glyphText: point.glyph, glyphColor: '#fff' }));
        return [type, pin];
      }));
      const pickup = markers.pickup;
      pickup.position = savedOrigin;
      pickup.map = map;
      mapAvailable = !mapsAuthFailed;
      if (!mapAvailable) return;
      for (const [type, button] of pointButtons) {
        button.disabled = false;
        button.addEventListener('click', () => {
          if (isMapActive() && !dragging && activePoint !== type) setActivePoint(type);
        });
      }
      setActivePoint(activePoint);

      async function lookupAddress(type, point, id, replaceCurrent) {
        const target = type === 'pickup' ? pickupAddress : address;
        const autoAddressKey = type === 'pickup' ? 'autoPickupAddress' : 'autoDestinationAddress';
        const previousAutoAddress = order.delivery?.[autoAddressKey];
        status(addressStatus, 'Mencari alamat titik ' + mapPoints[type].label.toLowerCase() + '…');
        try {
          const { results } = await geocoder.geocode({ location: point });
          const currentRevision = type === 'pickup' ? pickupRevision : destinationRevision;
          if (!isMapActive() || id !== currentRevision) return;
          const found = results[0]?.formatted_address;
          if (!found) throw new Error('Alamat tidak ditemukan');
          if (replaceCurrent || !target.value.trim() || target.value.trim() === previousAutoAddress) {
            target.value = found;
            order.delivery = { ...order.delivery, [autoAddressKey]: found };
            target.dispatchEvent(new Event('input', { bubbles: true }));
            status(addressStatus, 'Alamat titik ' + mapPoints[type].label.toLowerCase() + ' terisi otomatis. Periksa dan sesuaikan bila perlu.');
          } else {
            status(addressStatus, 'Alamat titik ' + mapPoints[type].label.toLowerCase() + ' ditemukan: ' + found);
          }
        } catch {
          const currentRevision = type === 'pickup' ? pickupRevision : destinationRevision;
          if (isMapActive() && id === currentRevision) {
            status(addressStatus, 'Alamat otomatis tidak tersedia. Isi alamat titik ' + mapPoints[type].label.toLowerCase() + ' secara manual.', true);
          }
        }
      }

      function clearRouteQuote() {
        delete order.delivery.distanceMeters;
        delete order.delivery.fee;
        delete order.delivery.pickupName;
      }

      async function calculateRoute() {
        const { point, origin = PICKUP_LOCATION } = order.delivery ?? {};
        const id = ++routeRevision;
        retryButton.hidden = true;
        if (!point) {
          status(routeStatus, 'Ongkir tersedia setelah titik antar dipilih.');
          return;
        }
        status(routeStatus, 'Menghitung jarak jalan dan ongkir…');
        try {
          const distanceMeters = await roadDistance(maps, origin, point);
          if (!isMapActive() || id !== routeRevision) return;
          if (!Number.isFinite(distanceMeters) || distanceMeters < 0) throw new Error('Rute tidak ditemukan');
          order.delivery = { ...order.delivery, point, origin, distanceMeters };
          saveDraft();
          updateQuote();
          status(routeStatus, 'Rute kendaraan ditemukan.');
        } catch {
          if (!isMapActive() || id !== routeRevision) return;
          status(routeStatus, 'Rute kendaraan tidak tersedia. Geser penanda atau hitung ulang.', true);
          retryButton.hidden = false;
        }
      }

      function showMarker(point) {
        markers.destination.position = point;
        markers.destination.map = map;
      }

      function selectDestination(point) {
        const id = ++destinationRevision;
        showMarker(point);
        order.delivery = { ...order.delivery, point, origin: order.delivery?.origin ?? PICKUP_LOCATION };
        clearRouteQuote();
        saveDraft();
        updateQuote();
        void lookupAddress('destination', point, id, true);
        void calculateRoute();
      }

      function selectPickup(origin) {
        const id = ++pickupRevision;
        pickup.position = origin;
        order.delivery = { ...order.delivery, origin, point: order.delivery?.point };
        clearRouteQuote();
        saveDraft();
        updateQuote();
        void lookupAddress('pickup', origin, id, true);
        void calculateRoute();
      }

      const selectPoint = { pickup: selectPickup, destination: selectDestination };
      for (const [type, pin] of Object.entries(markers)) {
        const isDestination = type === 'destination';
        pin.addEventListener('gmp-dragstart', () => {
          if (!isMapActive()) return;
          dragging = true;
          setActivePoint(type);
          routeRevision++;
          if (isDestination) {
            destinationRevision++;
            status(addressStatus, '');
          } else pickupRevision++;
          const { point, origin = PICKUP_LOCATION } = order.delivery ?? {};
          order.delivery = { ...order.delivery, point, origin };
          clearRouteQuote();
          saveDraft();
          updateQuote();
          status(routeStatus, 'Geser penanda ke ' + mapPoints[type].label.toLowerCase() + '.');
          retryButton.hidden = true;
        });
        pin.addEventListener('gmp-dragend', () => {
          dragging = false;
          if (!isMapActive() || !pin.position) return;
          const { lat, lng } = pin.position.toJSON?.() ?? pin.position;
          selectPoint[type]({ lat, lng });
        });
      }

      map.addListener('click', event => {
        if (!isMapActive() || dragging || !event.latLng) return;
        clearLocationRequest();
        selectPoint[activePoint](event.latLng.toJSON());
      });
      retryButton.addEventListener('click', () => {
        if (isMapActive() && !dragging && order.delivery?.point) void calculateRoute();
      });
      locationButton.addEventListener('click', () => {
        if (!isMapActive() || dragging) return;
        if (!navigator.geolocation || !window.isSecureContext) {
          status(locationStatus, 'Lokasi perangkat memerlukan browser yang mendukung dan halaman HTTPS atau localhost. Pilih titik di peta.', true);
          return;
        }
        const id = ++locationRevision;
        locationButton.disabled = true;
        status(locationStatus, 'Mencari lokasi perangkat…');
        navigator.geolocation.getCurrentPosition(({ coords }) => {
          if (!isMapActive() || id !== locationRevision) return;
          clearLocationRequest();
          const point = { lat: coords.latitude, lng: coords.longitude };
          selectPoint[activePoint](point);
          map.panTo(point);
        }, error => {
          if (!isMapActive() || id !== locationRevision) return;
          locationButton.disabled = false;
          const text = error.code === 1
            ? 'Izin lokasi ditolak. Izinkan akses lokasi di browser atau pilih titik di peta.'
            : 'Lokasi perangkat tidak ditemukan. Coba lagi atau pilih titik di peta.';
          status(locationStatus, text, true);
        }, { enableHighAccuracy: true, timeout: 10000 });
      });

      const point = order.delivery?.point;
      void lookupAddress('pickup', savedOrigin, pickupRevision, false);
      if (point) {
        showMarker(point);
        void lookupAddress('destination', point, destinationRevision, false);
      }
      if (deliveryQuote(order)) status(routeStatus, 'Titik jemput dan tujuan tersimpan.');
      else void calculateRoute();
    } catch (error) {
      if (form.isConnected) mapError(error.message && !GOOGLE_MAPS_API_KEY
        ? error.message
        : mapsAuthFailed ? 'Google Maps menolak akses. Hubungi admin KampusKirim.'
          : 'Peta gagal dimuat. Periksa koneksi lalu muat ulang halaman.');
    }
  }

  function setDrawer(open, restoreFocus = true) {
    drawerOpen = mobile.matches && open;
    sidebar.classList.toggle('is-open', drawerOpen);
    sidebar.inert = mobile.matches && !drawerOpen;
    sidebar.setAttribute('role', drawerOpen ? 'dialog' : 'complementary');
    if (drawerOpen) sidebar.setAttribute('aria-modal', 'true');
    else sidebar.removeAttribute('aria-modal');
    workspace.inert = drawerOpen;
    menu.setAttribute('aria-expanded', String(drawerOpen));
    backdrop.hidden = !drawerOpen;
    document.body.classList.toggle('drawer-open', drawerOpen);
    if (drawerOpen) element('close-menu').focus();
    else if (restoreFocus && mobile.matches) menu.focus();
  }

  menu.addEventListener('click', () => setDrawer(true));
  element('close-menu').addEventListener('click', () => setDrawer(false));
  backdrop.addEventListener('click', () => setDrawer(false));
  mobile.addEventListener('change', () => setDrawer(false, false));
  document.addEventListener('keydown', event => {
    if (!drawerOpen || document.querySelector('dialog[open]')) return;
    if (event.key === 'Escape') setDrawer(false);
    if (event.key !== 'Tab') return;
    const focusable = Array.from(sidebar.querySelectorAll('a[href], button:not([disabled])'));
    const first = focusable[0];
    const last = focusable.at(-1);
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  });

  document.querySelector('.skip-link').addEventListener('click', event => {
    event.preventDefault();
    page.focus();
  });

  const contact = element('contact-dialog');
  element('admin-list').innerHTML = admins.map((admin, index) => `
    <a class="admin-option" href="${chatUrl(admin)}" target="_blank" rel="noopener noreferrer">
      <span class="icon-tile green">${icon('whatsapp')}</span>
      <span>Admin ${index + 1}<small>${admin.label}</small></span>
    </a>`).join('');

  document.addEventListener('click', event => {
    if (event.target.closest('[data-contact]')) contact.showModal();
    const menuLink = event.target.closest('.sidebar a[href^="#"]');
    if (drawerOpen && menuLink) setDrawer(false, menuLink.hash === location.hash);
  });

  const heading = (title, description = '') => `
    <div class="page-heading">
      <h1 tabindex="-1">${title}</h1>
      ${description ? `<p>${description}</p>` : ''}
    </div>`;

  const notice = (text, glyph = 'info', color = 'blue') => `
    <div class="notice ${color}">${icon(glyph)}<p>${text}</p></div>`;

  function cards() {
    return `<div class="service-grid">${Object.entries(services).map(([key, service]) => `
      <article class="service-card">
        <span class="icon-tile ${service.color}">${icon(service.icon)}</span>
        <h3>${service.name}</h3>
        <p>${service.description}</p>
        <a class="service-link" href="#form/${key}" aria-label="Pilih ${service.name}">Pilih layanan</a>
      </article>`).join('')}</div>`;
  }

  function home() {
    return `
      <section class="hero" aria-labelledby="hero-title">
        <div class="hero-copy">
          <h1 id="hero-title" tabindex="-1">Butuh sesuatu?<br><span>Biar kami bantu antar.</span></h1>
          <p>Antar makanan, jastip, dan barang ringan di sekitar kampus UNIMED dan kos.</p>
          <a class="button button-primary hero-button" href="#pesan">${icon('plus')} Pesan Sekarang</a>
        </div>
        <div class="hero-art" aria-hidden="true">
          <div class="hero-orbit"></div>
          <div class="art-shadow"></div>
          <span class="art-pin">${icon('pin')}</span>
          <span class="art-spark spark-main">${icon('spark')}</span>
          <span class="art-spark spark-small">${icon('spark')}</span>
          <img src="assets/kurir.png" alt="" width="1536" height="1024" fetchpriority="high">
        </div>
      </section>
      <section class="home-section" aria-labelledby="services-title">
        <div class="section-heading"><h2 id="services-title">Pilih kebutuhanmu</h2></div>
        ${cards()}
      </section>`;
  }

  function servicePicker() {
    return heading('Pilih layanan') +
      `<section class="picker" aria-label="Pilihan layanan">${cards()}</section>`;
  }

  function authView(mode = 'login') {
    const registering = mode === 'register';
    page.innerHTML = heading(registering ? 'Buat akun KampusKirim' : 'Masuk ke KampusKirim',
      registering ? 'Buat akun agar pesanan dan statusnya tersimpan di akunmu.' : 'Masuk untuk melihat status dan riwayat pesananmu.') +
      `<div class="auth-layout">
        <form class="surface auth-card" id="auth-form" novalidate>
          ${registering ? `<label class="field-label" for="auth-name">Nama lengkap</label>
            <input id="auth-name" name="fullName" autocomplete="name" required minlength="2" placeholder="Nama lengkap">` : ''}
          <label class="field-label" for="auth-email">Email</label>
          <input id="auth-email" name="email" type="email" autocomplete="email" required placeholder="nama@email.com">
          <label class="field-label" for="auth-password">Password</label>
          <input id="auth-password" name="password" type="password" autocomplete="${registering ? 'new-password' : 'current-password'}" required minlength="6" placeholder="Minimal 6 karakter">
          ${registering ? '' : '<p class="auth-switch"><a href="#forgot-password">Lupa password?</a></p>'}
          <p class="auth-error" id="auth-error" role="alert" hidden></p>
          <button class="button button-primary" id="auth-submit" type="submit">${registering ? 'Daftar' : 'Masuk'}</button>
          <p class="auth-switch">${registering ? 'Sudah punya akun?' : 'Belum punya akun?'}
            <a href="#${registering ? 'login' : 'register'}">${registering ? 'Masuk' : 'Daftar sekarang'}</a>
          </p>
          ${registering ? '<p class="auth-note">Akun admin juga dibuat melalui pendaftaran ini. Pemilik project harus memberi role admin di Supabase; pendaftaran publik tidak otomatis memberi akses admin.</p>' : ''}
        </form>
      </div>`;

    const form = element('auth-form');
    const errorNode = element('auth-error');
    const button = element('auth-submit');
    form.addEventListener('submit', async event => {
      event.preventDefault();
      errorNode.hidden = true;
      const data = new FormData(form);
      const email = String(data.get('email') || '').trim();
      const password = String(data.get('password') || '');
      button.disabled = true;
      button.textContent = registering ? 'Membuat akun…' : 'Memeriksa akun…';
      try {
        if (registering) {
          const result = await KampusDatabase.signUp(email, password, String(data.get('fullName') || ''));
          if (!result.signedIn) {
            errorNode.textContent = 'Akun berhasil dibuat. Periksa email untuk konfirmasi, lalu masuk di halaman ini.';
            errorNode.classList.add('auth-success');
            errorNode.hidden = false;
            button.disabled = false;
            button.textContent = 'Daftar';
            return;
          }
          await KampusDatabase.refreshAdminState();
          showToast('Akun berhasil dibuat.');
        } else {
          await KampusDatabase.signIn(email, password);
          showToast('Berhasil masuk.');
        }
        const auth = KampusDatabase.getAuthState();
        const nextRoute = authReturnRoute || (auth.isAdmin ? 'admin' : 'riwayat');
        authReturnRoute = '';
        renderNavigationOnly();
        go(nextRoute);
      } catch (error) {
        errorNode.textContent = error.message || 'Tidak dapat memproses akun. Coba lagi.';
        errorNode.classList.remove('auth-success');
        errorNode.hidden = false;
        button.disabled = false;
        button.textContent = registering ? 'Daftar' : 'Masuk';
      }
    });
  }

  function forgotPasswordView() {
    page.innerHTML = heading('Lupa password?', 'Masukkan email akunmu. Jika terdaftar, kami akan mengirim tautan untuk membuat password baru.') +
      `<div class="auth-layout">
        <form class="surface auth-card" id="forgot-password-form">
          <label class="field-label" for="reset-email">Email</label>
          <input id="reset-email" name="email" type="email" autocomplete="email" required placeholder="nama@email.com">
          <p class="auth-error" id="reset-error" role="status" hidden></p>
          <button class="button button-primary" id="reset-submit" type="submit">Kirim tautan reset</button>
          <p class="auth-switch"><a href="#login">Kembali ke halaman masuk</a></p>
        </form>
      </div>`;

    const form = element('forgot-password-form');
    const errorNode = element('reset-error');
    const button = element('reset-submit');
    form.addEventListener('submit', async event => {
      event.preventDefault();
      errorNode.hidden = true;
      button.disabled = true;
      button.textContent = 'Mengirim…';
      try {
        await KampusDatabase.requestPasswordReset(new FormData(form).get('email'));
        errorNode.textContent = 'Jika email terdaftar, tautan reset password akan dikirim. Periksa juga folder spam.';
        errorNode.classList.add('auth-success');
        errorNode.hidden = false;
        button.textContent = 'Tautan dikirim';
      } catch (error) {
        errorNode.textContent = error.message || 'Tautan reset tidak dapat dikirim. Coba lagi.';
        errorNode.classList.remove('auth-success');
        errorNode.hidden = false;
        button.disabled = false;
        button.textContent = 'Kirim tautan reset';
      }
    });
  }

  function resetPasswordView() {
    page.innerHTML = heading('Buat password baru', 'Tautan reset hanya dapat digunakan sekali. Setelah berhasil, masuk kembali dengan password baru.') +
      `<div class="auth-layout">
        <form class="surface auth-card" id="new-password-form">
          <label class="field-label" for="new-password">Password baru</label>
          <input id="new-password" name="password" type="password" autocomplete="new-password" required minlength="6" placeholder="Minimal 6 karakter">
          <label class="field-label" for="confirm-password">Ulangi password baru</label>
          <input id="confirm-password" name="confirmPassword" type="password" autocomplete="new-password" required minlength="6" placeholder="Ulangi password baru">
          <p class="auth-error" id="new-password-error" role="alert" hidden></p>
          <button class="button button-primary" id="new-password-submit" type="submit">Simpan password baru</button>
          <p class="auth-switch"><a href="#forgot-password">Minta tautan reset baru</a></p>
        </form>
      </div>`;

    const form = element('new-password-form');
    const errorNode = element('new-password-error');
    const button = element('new-password-submit');
    form.addEventListener('submit', async event => {
      event.preventDefault();
      errorNode.hidden = true;
      const data = new FormData(form);
      const password = String(data.get('password') || '');
      if (password !== data.get('confirmPassword')) {
        errorNode.textContent = 'Password tidak sama. Periksa kembali kedua kolom.';
        errorNode.hidden = false;
        return;
      }
      button.disabled = true;
      button.textContent = 'Menyimpan…';
      try {
        await KampusDatabase.updatePassword(password);
        await KampusDatabase.signOut();
        showToast('Password berhasil diubah. Silakan masuk dengan password baru.');
        go('login');
      } catch (error) {
        errorNode.textContent = error.message || 'Password belum dapat diperbarui. Coba minta tautan reset baru.';
        errorNode.hidden = false;
        button.disabled = false;
        button.textContent = 'Simpan password baru';
      }
    });
  }

  function renderNavigationOnly() {
    const [route] = location.hash.slice(1).split('/');
    const section = ['form', 'review', 'whatsapp', 'pesan'].includes(route) ? 'pesan' : route;
    element('navigation').innerHTML = navigationItems().map(([link, glyph, label]) =>
      `<a href="#${link}" ${link === section ? 'aria-current="page"' : ''}>${icon(glyph)}<span>${label}</span></a>`).join('');
  }

  function accountView() {
    const auth = KampusDatabase.getAuthState();
    if (!auth.user) {
      authView('login');
      return;
    }
    const fullName = auth.user.user_metadata?.full_name || 'Pengguna KampusKirim';
    page.innerHTML = heading('Akun saya', 'Kelola sesi masuk dan akses KampusKirim.') +
      `<section class="surface account-card">
        <span class="icon-tile green large">${icon('user')}</span>
        <h2>${escape(fullName)}</h2>
        <p>${escape(auth.user.email || '')}</p>
        <p class="account-role">${auth.isAdmin ? 'Admin KampusKirim' : 'Akun pelanggan'}</p>
        ${auth.error ? notice('Skema autentikasi belum lengkap di Supabase. Jalankan migrasi KampusKirim yang terbaru untuk mengaktifkan pemeriksaan role.', 'info') : ''}
        <div class="actions">
          ${auth.isAdmin ? '<a class="button button-primary" href="#admin">Buka panel admin</a>' : ''}
          <button class="button button-outline" id="sign-out" type="button">Keluar</button>
        </div>
      </section>`;
  }

  function adminStatusGroup(status) {
    if (['opened', 'sent'].includes(status)) return 'new';
    if (['accepted', 'in_progress'].includes(status)) return 'progress';
    return status;
  }

  function adminOrderCard(order) {
    const service = services[order.service] || { name: 'Pesanan', color: 'blue', icon: 'box' };
    const values = order.values || {};
    const items = values.parcel || (order.items || []).map(item => item.name).filter(Boolean).join(', ');
    const routeRows = [
      ['Jemput', values.pickup || '—'], ['Antar', values.destination || '—'],
      ['Detail', items || '—'], ['Telepon', values.phone || '—'],
    ];
    let action = '';
    if (['opened', 'sent'].includes(order.status)) {
      action = `<button class="button button-primary" type="button" data-admin-next="accepted" data-order-id="${order.id}">Terima pesanan</button>`;
    } else if (order.status === 'accepted') {
      action = `<button class="button button-primary" type="button" data-admin-next="in_progress" data-order-id="${order.id}">Mulai proses</button>`;
    } else if (order.status === 'in_progress') {
      action = `<div class="proof-actions">
        <label class="button button-outline proof-picker" for="proof-file-${order.id}">Ambil foto bukti
          <input id="proof-file-${order.id}" data-proof-input="${order.id}" type="file" accept="image/*" capture="environment">
        </label>
        <img class="proof-preview" id="proof-preview-${order.id}" alt="Pratinjau foto bukti" hidden>
        <button class="button button-primary" type="button" data-complete-order="${order.id}" disabled>Foto &amp; selesaikan</button>
      </div>`;
    } else if (order.status === 'completed' && order.deliveryProofPath) {
      action = `<button class="button button-outline" type="button" data-view-proof="${order.id}" data-proof-path="${escape(order.deliveryProofPath)}">Lihat foto bukti</button>
        <div class="proof-result" id="proof-result-${order.id}"></div>`;
    }
    return `<article class="surface admin-order-card" data-order-group="${adminStatusGroup(order.status)}">
      <div class="admin-order-top">
        <div><p class="history-meta">${localCode(order)} · ${escape(formatDate(order.createdAt))}</p><h2>${escape(service.name)}</h2></div>
        ${badge(order)}
      </div>
      <p class="admin-customer"><strong>${escape(values.customer || 'Nama belum tersedia')}</strong><span>${escape(values.phone || '')}</span></p>
      <dl class="admin-order-details">${routeRows.map(([label, value]) => `<div><dt>${label}</dt><dd>${escape(value)}</dd></div>`).join('')}</dl>
      ${values.note ? `<p class="admin-note"><strong>Catatan:</strong> ${escape(values.note)}</p>` : ''}
      ${action ? `<div class="admin-order-actions">${action}</div>` : ''}
    </article>`;
  }

  async function adminDashboardView() {
    page.innerHTML = heading('Pesanan masuk', 'Pantau pesanan pelanggan dan perbarui status pengantaran.') +
      '<div class="surface empty"><p>Memuat pesanan…</p></div>';
    for (const pending of proofFiles.values()) {
      if (pending.previewUrl) URL.revokeObjectURL(pending.previewUrl);
    }
    proofFiles.clear();
    try {
      const isAdmin = await KampusDatabase.refreshAdminState();
      if (!isAdmin) {
        const auth = KampusDatabase.getAuthState();
        page.innerHTML = heading('Panel admin', 'Halaman ini hanya untuk akun yang diberi akses admin.') +
          (auth.error ? notice('Jalankan migrasi database KampusKirim terlebih dahulu. Setelah itu, pemilik project perlu menetapkan akun admin melalui SQL Editor.', 'info') : notice('Akun ini belum memiliki role admin. Minta pemilik project menambahkan role admin untuk email akunmu.', 'info')) +
          '<a class="button button-outline" href="#akun">Kembali ke akun</a>';
        return;
      }
      const orders = await KampusDatabase.listOrders();
      const counts = {
        all: orders.length,
        new: orders.filter(order => adminStatusGroup(order.status) === 'new').length,
        progress: orders.filter(order => adminStatusGroup(order.status) === 'progress').length,
        completed: orders.filter(order => order.status === 'completed').length,
        cancelled: orders.filter(order => order.status === 'cancelled').length,
      };
      const tabs = [
        ['all', 'Semua'], ['new', 'Belum diproses'], ['progress', 'Dalam proses'],
        ['completed', 'Selesai'], ['cancelled', 'Dibatalkan'],
      ];
      const filtered = orders.filter(order => adminFilter === 'all' || adminStatusGroup(order.status) === adminFilter);
      page.innerHTML = heading('Pesanan masuk', 'Kelola pesanan pelanggan dan bukti pengantaran.') +
        `<div class="admin-summary">${tabs.map(([key, label]) => `<button type="button" class="admin-tab ${adminFilter === key ? 'is-active' : ''}" data-admin-filter="${key}"><span>${label}</span><strong>${counts[key]}</strong></button>`).join('')}</div>
        <div class="admin-order-list">${filtered.length ? filtered.map(adminOrderCard).join('') : `<div class="surface empty"><span class="icon-tile green large">${icon('box')}</span><h2>Belum ada pesanan di kategori ini.</h2><p>Pesanan baru akan muncul setelah pelanggan mengirim permintaan.</p></div>`}</div>`;
    } catch (error) {
      page.innerHTML = heading('Pesanan belum dapat dimuat', 'Periksa koneksi Supabase dan migrasi database KampusKirim.') +
        notice(escape(error.message || 'Terjadi kesalahan saat mengambil pesanan.'), 'info');
    }
  }

  async function compressProofPhoto(file) {
    if (!file?.type?.startsWith('image/')) throw new Error('Pilih gambar dari kamera atau galeri.');
    if (!('createImageBitmap' in window)) throw new Error('Browser ini belum mendukung kompresi foto. Coba browser terbaru.');
    const bitmap = await createImageBitmap(file);
    const maxSide = 1600;
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close?.();
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.78));
    if (!blob) throw new Error('Foto tidak dapat diproses. Coba ambil foto lagi.');
    return new File([blob], 'delivery-proof.jpg', { type: 'image/jpeg', lastModified: Date.now() });
  }

  async function showDeliveryProof(orderId, path, button) {
    const container = element('proof-result-' + orderId);
    if (!container) return;
    button.disabled = true;
    button.textContent = 'Membuka foto…';
    try {
      const url = await KampusDatabase.proofUrl(path);
      const link = document.createElement('a');
      link.href = url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.textContent = 'Buka foto ukuran penuh';
      const image = document.createElement('img');
      image.className = 'proof-image';
      image.src = url;
      image.alt = 'Foto bukti pesanan ' + localCode({ id: orderId });
      container.replaceChildren(image, link);
      button.hidden = true;
    } catch (error) {
      button.disabled = false;
      button.textContent = 'Coba buka foto lagi';
      showToast(error.message || 'Foto bukti tidak dapat dibuka.');
    }
  }

  function progress(current) {
    return `<ol class="progress" aria-label="Langkah pemesanan">
      <li class="${current === 1 ? 'current' : 'complete'}" ${current === 1 ? 'aria-current="step"' : ''}><span>${current === 1 ? '1' : icon('check')}</span> Isi detail</li>
      <li class="${current === 2 ? 'current' : ''}" ${current === 2 ? 'aria-current="step"' : ''}><span>2</span> Periksa pesanan</li>
    </ol>`;
  }

  function field(spec, value) {
    const id = 'field-' + spec.name;
    const label = `${escape(spec.label)} ${spec.required ? '<span class="required" aria-hidden="true">*</span>' : '<span class="optional">(opsional)</span>'}`;
    if (spec.type === 'checkbox') return `
      <label class="checkbox-line field-wide"><input type="checkbox" name="${spec.name}" ${value ? 'checked' : ''}><span>${escape(spec.label)}</span></label>`;

    const encoded = escape(value);
    const placeholder = spec.placeholder ? `placeholder="${escape(spec.placeholder)}"` : '';
    const described = `aria-describedby="${id}-error${spec.hint ? ' ' + id + '-hint' : ''}"`;
    const shared = `name="${spec.name}" id="${id}" ${described} ${spec.required ? 'required' : ''}`;
    let control;
    if (spec.options) {
      control = `<select ${shared}><option value="">Pilih ukuran</option>${spec.options.map(option => `<option ${value === option ? 'selected' : ''}>${option}</option>`).join('')}</select>`;
    } else if (spec.type === 'textarea') {
      control = `<textarea ${shared} ${placeholder} rows="3">${encoded}</textarea>`;
    } else {
      control = `<input ${shared} ${placeholder} type="${spec.type || 'text'}" value="${encoded}" ${spec.type === 'number' ? 'min="1" step="1" inputmode="numeric"' : ''} ${spec.autocomplete ? `autocomplete="${spec.autocomplete}"` : ''}>`;
    }
    return `<div class="field ${spec.wide || spec.type === 'textarea' ? 'field-wide' : ''}">
      <label for="${id}">${label}</label>${control}
      ${spec.hint ? `<small class="field-hint" id="${id}-hint">${escape(spec.hint)}</small>` : ''}
      <small class="field-error" id="${id}-error" hidden></small>
    </div>`;
  }

  function renderItems(order) {
    return order.items.map((item, index) => `<div class="item-fields">
      <div class="item-header"><h3>Item ${index + 1}</h3>
        ${order.items.length > 1 ? `<button class="text-button" type="button" data-remove-item="${index}" aria-label="Hapus item ${index + 1}">Hapus</button>` : ''}
      </div>
      <div class="field-grid">${itemFields(order.service).map(spec =>
        field({ ...spec, name: `item-${index}-${spec.name}` }, item[spec.name])).join('')}</div>
    </div>`).join('');
  }

  function costDetails(quote) {
    return `<dl class="cost-details">
      <div><dt>Jarak jalan</dt><dd>${quote ? formatDistance(quote.distanceMeters) : '—'}</dd></div>
      <div><dt>Ongkir</dt><dd>${quote ? formatMoney(quote.fee) : '—'}</dd></div>
    </dl>`;
  }

  function formSection(section, order) {
    const content = `${section.hint ? `<p class="section-hint">${section.hint}</p>` : ''}
      ${section.map ? destinationMap() : ''}
      ${section.items ? `<div id="items">${renderItems(order)}</div>
        <button class="button button-outline add-item" type="button" id="add-item">${icon('plus')} Tambah item</button>` :
        `<div class="field-grid">${section.fields.map(spec => field(spec, order.values[spec.name])).join('')}</div>`}
      ${section.map ? `<div id="form-cost" aria-live="polite">${costDetails(deliveryQuote(order))}</div>` : ''}`;
    if (section.collapsible) {
      const hasValues = section.fields.some(spec => spec.type === 'checkbox'
        ? Boolean(order.values[spec.name]) : String(order.values[spec.name] ?? '').trim());
      return `<details class="surface form-section optional-section" ${hasValues ? 'open' : ''}>
        <summary><strong>${section.title}</strong><span>Opsional</span>${icon('chevron')}</summary>
        <div class="optional-fields">${content}</div>
      </details>`;
    }
    return `<section class="surface form-section">
      <h2>${section.title}</h2>${content}
    </section>`;
  }

  function formView(order) {
    const layout = sections(order.service);
    page.innerHTML = heading('Form ' + services[order.service].name, 'Kolom bertanda * wajib diisi.') + progress(1) +
      `<div class="order-layout">
        <form class="order-form" id="order-form" novalidate>
          ${layout.map(section => formSection(section, order)).join('')}
          <p class="form-alert" id="form-alert" role="alert" hidden></p>
          <div class="actions">
            <a class="button button-outline" href="#pesan">Kembali</a>
            <button class="button button-primary" type="submit">Periksa Pesanan</button>
          </div>
        </form>
        <aside class="surface order-aside">
          <span class="icon-tile ${services[order.service].color}">${icon(services[order.service].icon)}</span>
          <h2>${services[order.service].name}</h2>
          <p>${services[order.service].description}</p>
          <p class="muted">Harga barang dan pembayaran dikonfirmasi lewat WhatsApp.</p>
          <p class="aside-note">Draf tersimpan di browser ini saat kamu mengisi formulir.</p>
        </aside>
      </div>`;

    const form = element('order-form');
    const alert = element('form-alert');
    const costs = element('form-cost');
    function updateQuote() {
      const quote = deliveryQuote(order);
      costs.innerHTML = costDetails(quote);
      if (quote && alert.dataset.routeError) {
        alert.hidden = true;
        delete alert.dataset.routeError;
      }
    }

    function readForm() {
      const data = new FormData(form);
      for (const section of layout) {
        for (const spec of section.fields ?? []) {
          order.values[spec.name] = spec.type === 'checkbox' ? data.has(spec.name) : String(data.get(spec.name)).trim();
        }
      }
      if (order.service !== 'barang') {
        order.items = order.items.map((_, index) => Object.fromEntries(itemFields(order.service).map(spec =>
          [spec.name, String(data.get(`item-${index}-${spec.name}`)).trim()])));
      }
    }
    function saveDraft() {
      persist(order);
      const route = `#form/${order.service}/${order.id}`;
      if (location.hash !== route) history.replaceState(null, '', route);
    }
    function displayError(name, error) {
      const input = form.elements.namedItem(name);
      const label = element('field-' + name + '-error');
      if (!input || !label) return;
      input.setAttribute('aria-invalid', String(Boolean(error)));
      label.textContent = error;
      label.hidden = !error;
    }
    function validateInput(input) {
      let spec = layout.flatMap(section => section.fields ?? []).find(item => item.name === input.name);
      if (input.name?.startsWith('item-')) spec = itemFields(order.service).find(item => item.name === input.name.split('-')[2]);
      if (spec) displayError(input.name, input.validity.badInput ? 'Periksa kembali angka, tanggal, atau waktu.' : fieldError(spec, input.value));
    }
    form.addEventListener('input', event => {
      readForm();
      saveDraft();
      if (event.target.getAttribute('aria-invalid') === 'true') validateInput(event.target);
    });
    form.addEventListener('focusout', event => validateInput(event.target));

    if (order.service !== 'barang') {
      const items = element('items');
      element('add-item').addEventListener('click', () => {
        readForm();
        order.items.push({ name: '', quantity: '1', variant: '' });
        items.innerHTML = renderItems(order);
        saveDraft();
        element(`field-item-${order.items.length - 1}-name`).focus();
      });
      items.addEventListener('click', event => {
        const button = event.target.closest('[data-remove-item]');
        if (!button || order.items.length <= 1) return;
        const index = Number(button.dataset.removeItem);
        readForm();
        order.items.splice(index, 1);
        items.innerHTML = renderItems(order);
        saveDraft();
        element(`field-item-${Math.min(index, order.items.length - 1)}-name`).focus();
      });
    }

    form.addEventListener('submit', event => {
      event.preventDefault();
      readForm();
      const errors = validate(order);
      for (const input of form.elements) {
        if (input.validity?.badInput) errors[input.name] = 'Periksa kembali angka, tanggal, atau waktu.';
        if (input.name) displayError(input.name, errors[input.name] ?? '');
      }
      const firstError = form.querySelector('[aria-invalid="true"]');
      delete alert.dataset.routeError;
      if (Object.keys(errors).length) {
        alert.hidden = false;
        alert.textContent = 'Periksa kolom yang ditandai sebelum melanjutkan.';
        (firstError || element('add-item'))?.focus();
        return;
      }
      if (!deliveryQuote(order)) {
        alert.hidden = false;
        alert.dataset.routeError = 'true';
        alert.textContent = 'Pilih titik antar dan tunggu sampai ongkir tersedia.';
        element('destination-map').scrollIntoView({ block: 'center' });
        return;
      }
      saveDraft();
      go('review/' + order.id);
    });
    void setupDestinationMap(order, form, saveDraft, updateQuote);
  }

  function summaryCards(order, quote) {
    return `<div class="summary-grid">${summary(order, quote).map(group => `
      <section class="surface summary-card">
        <h2>${icon(group.icon)} ${group.title}</h2>
        <dl>${group.rows.map(([label, value]) => `<div><dt>${escape(label)}</dt><dd>${escape(value || '—')}</dd></div>`).join('')}</dl>
      </section>`).join('')}</div>`;
  }

  function reviewView(order) {
    const firstChoice = admins.find(admin => admin.number === order.admin) || admins[0];
    const quote = deliveryQuote(order);
    const canOrder = Boolean(quote) && !Object.keys(validate(order)).length;
    page.innerHTML = heading('Periksa pesananmu', 'Cek detail dan pilih admin yang akan kamu hubungi.') + progress(2) +
      `<div class="order-layout review-layout">
        ${summaryCards(order)}
        <form class="surface order-aside review-actions" id="review-form">
          <h2>Ringkasan ongkir</h2>
          ${costDetails(quote)}
          <p>Harga barang dan pembayaran dikonfirmasi lewat WhatsApp.</p>
          ${KampusDatabase.isConfigured() ? '<p>Detail pesanan disimpan online agar dapat diproses admin.</p>' : ''}
          ${canOrder ? '' : '<p>Lengkapi detail dan pilih tujuan lewat tombol Ubah pesanan.</p>'}
          <label class="field-label" for="admin">Admin tujuan</label>
          <select name="admin" id="admin">${admins.map(admin => `<option value="${admin.number}" ${admin === firstChoice ? 'selected' : ''}>${admin.label}</option>`).join('')}</select>
          <label class="checkbox-line"><input type="checkbox" required id="review-confirm" ${canOrder ? '' : 'disabled'}><span>Saya sudah memeriksa detail pesanan.</span></label>
          <button class="button button-primary" id="launch-chat" type="submit" disabled>${icon('whatsapp')} Pesan via WhatsApp</button>
          <a class="button button-outline" href="#form/${order.service}/${order.id}">Ubah pesanan</a>
        </form>
      </div>`;
    const confirm = element('review-confirm');
    const launch = element('launch-chat');
    const adminSelect = element('admin');
    adminSelect.addEventListener('change', () => {
      if (order.status === 'draft') {
        order.admin = adminSelect.value;
        persist(order);
      }
    });
    confirm.addEventListener('change', () => { launch.disabled = !canOrder || !confirm.checked; });
    element('review-form').addEventListener('submit', async event => {
      event.preventDefault();
      const admin = admins.find(item => item.number === adminSelect.value);
      if (!admin || !confirm.checked || !canOrder) return;
      const markedSent = order.status === 'sent' && order.admin === admin.number;
      const prepared = {
        ...order,
        status: markedSent ? 'sent' : 'opened',
        admin: admin.number,
        delivery: { ...order.delivery, fee: quote.fee, pickupName: quote.pickupName },
        message: order.message || message(order, quote),
        templateVersion: order.message ? order.templateVersion : 3,
        openedAt: new Date().toISOString(),
        markedSentAt: markedSent ? order.markedSentAt : undefined,
      };
      const chatWindow = window.open('about:blank', '_blank');
      launch.disabled = true;
      launch.textContent = 'Menyimpan pesanan…';
      try {
        const result = await KampusDatabase.saveOrder(prepared);
        if (!result.saved) throw new Error('Pesanan belum dapat disimpan online. Coba lagi.');
        persist(prepared);
        if (chatWindow) {
          chatWindow.opener = null;
          chatWindow.location.replace(chatUrl(admin, prepared.message));
        }
        go('whatsapp/' + order.id);
      } catch (error) {
        chatWindow?.close();
        launch.disabled = false;
        launch.innerHTML = `${icon('whatsapp')} Pesan via WhatsApp`;
        showToast(error.message || 'Pesanan belum tersimpan. Periksa koneksi dan coba lagi.');
      }
    });
  }

  async function copyMessage(body) {
    try {
      await navigator.clipboard.writeText(body);
      showToast('Pesan disalin.');
    } catch {
      const dialog = element('copy-dialog');
      const text = element('manual-message');
      text.value = body;
      dialog.showModal();
      text.focus();
      text.select();
    }
  }

  function handoffView(order) {
    const admin = admins.find(item => item.number === order.admin) || admins[0];
    page.innerHTML = `<div class="handoff surface">
      <span class="icon-tile green large">${icon('whatsapp')}</span>
      ${heading('Pesananmu sudah disiapkan.', 'Lanjutkan ke chat WhatsApp admin ' + admin.label + '.')}
      <ol class="handoff-steps">
        <li>Buka chat Admin KampusKirim.</li>
        <li>Periksa isi pesan yang sudah terisi.</li>
        <li>Tekan <strong>Kirim</strong> di WhatsApp dan tunggu balasan admin.</li>
      </ol>
      <div class="actions">
        <a class="button button-primary" href="${escape(chatUrl(admin, order.message))}" target="_blank" rel="noopener noreferrer">${icon('whatsapp')} Buka WhatsApp</a>
        <button class="button button-outline" type="button" id="copy-order">${icon('copy')} Salin template pesan</button>
      </div>
      <p class="muted">Jika WhatsApp tidak terbuka, salin pesannya dan buka chat admin secara manual.</p>
      ${notice(order.status === 'sent' ? 'Pesanan ini sudah ditandai terkirim dan statusnya tersimpan di akunmu.'
        : 'Setelah menekan Kirim di WhatsApp, tandai pesanan ini agar admin tahu pesan sudah dikirim.', order.status === 'sent' ? 'check' : 'info', 'green')}
      <div class="handoff-footer">
        ${order.status === 'sent' ? '<a class="text-button" href="#riwayat">Lihat Pesanan Saya</a>' : '<button class="text-button" type="button" id="mark-sent">Saya sudah menekan Kirim</button>'}
        <a class="text-button" href="#review/${order.id}">Kembali ke ringkasan</a>
      </div>
    </div>`;
    element('copy-order').addEventListener('click', () => copyMessage(order.message));
    element('mark-sent')?.addEventListener('click', async event => {
      const markedOrder = { ...order, status: 'sent', markedSentAt: new Date().toISOString() };
      const button = event.currentTarget;
      button.disabled = true;
      button.textContent = 'Menyimpan status…';
      try {
        const result = await KampusDatabase.markOrderSent(order.id);
        if (!result.updated) throw new Error('Status pesanan belum dapat diperbarui. Coba lagi.');
        persist(markedOrder);
        handoffView(markedOrder);
        page.querySelector('.handoff-footer a').focus();
        showToast('Status terkirim tersimpan di akunmu.');
      } catch (error) {
        button.disabled = false;
        button.textContent = 'Saya sudah menekan Kirim';
        showToast(error.message || 'Status gagal diperbarui. Periksa koneksi lalu coba lagi.');
      }
    });
  }

  function badge(order) {
    return `<span class="status status-${order.status}">${orderStatus[order.status]}</span>`;
  }

  async function historyView() {
    page.innerHTML = heading('Pesanan Saya', 'Pantau perkembangan pesananmu dari akun ini.') +
      '<div class="surface empty"><p>Memuat pesanan…</p></div>';
    try {
      const orders = await KampusDatabase.listOrders();
      const filtered = orders.filter(order => filter === 'all' || order.status === filter);
      page.innerHTML = heading('Pesanan Saya', 'Status dan bukti pengantaran tersimpan di akunmu.') +
        `<div class="history-tools"><label for="history-filter">Filter status</label>
          <select id="history-filter">
            ${Object.entries({ all: 'Semua', ...orderStatus }).map(([key, label]) => `<option value="${key}" ${key === filter ? 'selected' : ''}>${label}</option>`).join('')}
          </select>
          <button class="button button-outline" type="button" id="refresh-history">Muat ulang</button>
        </div>
        ${filtered.length ? `<div class="history-grid">${filtered.map(order => {
          const service = services[order.service] || { name: 'Pesanan', color: 'blue', icon: 'box' };
          const items = order.values?.parcel || (order.items || []).map(item => item.name).filter(Boolean).join(', ');
          return `<article class="surface history-card">
            <div class="history-card-top"><span class="icon-tile ${service.color}">${icon(service.icon)}</span>${badge(order)}</div>
            <p class="history-meta">${localCode(order)} · ${formatDate(order.createdAt)}</p>
            <h2>${escape(service.name)}</h2>
            <p class="history-items">${escape(items || 'Detail barang belum diisi')}</p>
            <p class="history-destination">${icon('pin')} <span>${escape(order.values?.destination || 'Tujuan belum diisi')}</span></p>
            <div class="history-actions"><a class="button button-outline" href="#riwayat/${order.id}">Lihat status &amp; detail</a></div>
          </article>`;
        }).join('')}</div>` : `<div class="surface empty">
          <span class="icon-tile green large">${icon('box')}</span>
          <h2>${orders.length ? 'Belum ada pesanan dengan status ini.' : 'Belum ada pesanan.'}</h2>
          <p>${orders.length ? 'Pilih status lain untuk melihat pesananmu.' : 'Pesanan yang dikirim akan tampil di sini.'}</p>
          ${orders.length ? '' : '<a class="button button-primary" href="#pesan">Buat Pesanan</a>'}
        </div>`}`;
      element('history-filter').addEventListener('change', event => {
        filter = event.target.value;
        void historyView();
      });
      element('refresh-history').addEventListener('click', () => void historyView());
    } catch (error) {
      page.innerHTML = heading('Pesanan belum dapat dimuat', 'Pastikan migrasi akun KampusKirim sudah dijalankan di Supabase.') +
        notice(escape(error.message || 'Terjadi kesalahan saat membaca pesanan.'), 'info');
    }
  }

  function historyDetail(order) {
    page.innerHTML = heading('Detail pesanan', localCode(order) + ' · ' + formatDate(order.createdAt)) +
      `<div class="detail-status">${badge(order)}</div>
      ${summaryCards(order, deliveryQuote(order))}
      ${order.message ? `<details class="surface message-details"><summary>Template pesan WhatsApp</summary>
        <pre>${escape(order.message)}</pre></details>` : ''}
      <div class="actions detail-actions">
        <a class="button button-outline" href="#riwayat">Kembali ke riwayat</a>
        ${order.status === 'draft'
          ? `<a class="button button-primary" href="#form/${order.service}/${order.id}">Lanjutkan draf</a>`
          : `<a class="button button-primary" href="#whatsapp/${order.id}">Lihat panduan WhatsApp</a>
            <button class="button button-outline" data-copy="${order.id}" type="button">Salin pesan</button>
            <button class="text-button" data-contact type="button">Hubungi Admin</button>`}
      </div>
      ${order.status === 'completed' && order.deliveryProofPath ? '<section class="surface delivery-proof" id="customer-proof"><h2>Foto bukti pengantaran</h2><p>Memuat foto…</p></section>' : ''}`;
    if (order.status === 'completed' && order.deliveryProofPath) {
      KampusDatabase.proofUrl(order.deliveryProofPath).then(url => {
        const proof = element('customer-proof');
        if (!proof) return;
        const image = document.createElement('img');
        image.className = 'proof-image';
        image.src = url;
        image.alt = 'Foto bukti pengantaran ' + localCode(order);
        proof.replaceChildren(Object.assign(document.createElement('h2'), { textContent: 'Foto bukti pengantaran' }), image);
      }).catch(() => {
        const proof = element('customer-proof');
        if (proof) proof.innerHTML = '<h2>Foto bukti pengantaran</h2><p>Foto bukti belum dapat dibuka.</p>';
      });
    }
  }

  async function customerOrderDetail(orderId) {
    page.innerHTML = heading('Detail pesanan', 'Memuat status terbaru…') +
      '<div class="surface empty"><p>Memuat pesanan…</p></div>';
    try {
      const orders = await KampusDatabase.listOrders();
      const order = orders.find(item => item.id === orderId);
      if (order) historyDetail(order);
      else missing();
    } catch (error) {
      page.innerHTML = heading('Detail pesanan belum dapat dimuat') + notice(escape(error.message), 'info');
    }
  }

  const questions = [
    ['Bagaimana cara memesan?', 'Pilih layanan, isi detail, dan periksa pesanan. Buka WhatsApp dari halaman ringkasan, lalu tekan Kirim di chat admin.'],
    ['Kapan pesanan dikonfirmasi?', 'Setelah pesan diterima, admin akan memeriksa dan membalas lewat WhatsApp.'],
    ['Berapa ongkirnya?', `Ongkir dihitung dari jarak jalan antara titik jemput dan tujuan yang dipilih di peta dengan tarif ${formatMoney(DELIVERY_RATE_PER_KM)} per km. Harga barang dan pembayaran dikonfirmasi lewat WhatsApp.`],
    ['Area mana yang dilayani?', 'Kampus utama UNIMED dan kos di sekitarnya. Tanyakan ke admin apakah titik pengambilan dan tujuanmu terjangkau.'],
    ['Barang apa saja yang dapat diantar?', 'Layanan berfokus pada barang ringan, seperti dokumen, buku, dan alat tulis. Tanyakan dahulu untuk barang besar, rapuh, bernilai tinggi, atau yang perlu penanganan khusus.'],
    ['Bagaimana jika barang jastip habis?', 'Admin akan menghubungimu untuk meminta persetujuan, kecuali kamu sudah mengizinkan penggantian dengan barang serupa di formulir.'],
    ['Bagaimana cara membatalkan pesanan?', 'Hubungi admin melalui chat pesananmu. Admin akan menjelaskan pilihan berdasarkan kondisi pesanan.'],
    ['Kapan admin menerima pesanan?', 'Hubungi admin untuk menanyakan jam layanan dan ketersediaan.'],
  ];

  function help(area) {
    return heading('Pusat Bantuan', 'Temukan jawaban tentang pemesanan, jangkauan, dan layanan KampusKirim.') +
      `<div class="help-layout">
        <section class="surface faq" aria-label="Pertanyaan umum">
          <h2>Pertanyaan umum</h2>
          ${questions.map(([question, answer], index) => `<details ${area && index === 3 ? 'open' : ''}><summary>${question} ${icon('chevron')}</summary><p>${answer}</p></details>`).join('')}
        </section>
        <aside class="surface order-aside help-aside">
          <span class="icon-tile green">${icon('whatsapp')}</span>
          <h2>Butuh bantuan lain?</h2>
          <p>Tanya langsung ke Admin KampusKirim melalui WhatsApp.</p>
          <button class="button button-primary" type="button" data-contact>Hubungi Admin</button>
        </aside>
      </div>
      ${notice('Pesanan yang dikirim tersimpan di akunmu agar statusnya bisa dipantau. Detail kontak dan alamat diteruskan kepada admin yang kamu pilih.', 'info')}`;
  }

  function missing() {
    page.innerHTML = heading('Pesanan tidak ditemukan', 'Buka riwayat untuk melihat pesanan yang tersimpan di browser ini.') +
      '<a class="button button-primary" href="#riwayat">Lihat Pesanan Saya</a>';
  }

  function render(moveFocus = true) {
    let [route, key, id] = location.hash.slice(1).split('/');
    const auth = KampusDatabase.getAuthState();
    if (['form', 'review', 'whatsapp', 'riwayat', 'admin'].includes(route) && !auth.user) {
      authReturnRoute = location.hash.slice(1);
      route = 'login';
      key = '';
      id = '';
    }
    const authRoutes = ['login', 'register', 'forgot-password', 'reset-password'];
    const section = ['riwayat', 'bantuan', 'admin', 'akun', ...authRoutes].includes(route) ?
      (authRoutes.includes(route) ? 'akun' : route) :
      ['pesan', 'form', 'review', 'whatsapp'].includes(route) ? 'pesan' : 'beranda';
    const navItems = navigationItems();
    const title = navItems.find(entry => entry[0] === section)?.[2] || 'Beranda';
    element('page-label').textContent = title;
    document.title = title + ' | KampusKirim';
    element('navigation').innerHTML = navItems.map(([link, glyph, label]) =>
      `<a href="#${link}" ${link === section ? 'aria-current="page"' : ''}>${icon(glyph)}<span>${label}</span></a>`).join('');
    if (drawerOpen) setDrawer(false, false);

    if (route === 'login' || route === 'register') authView(route);
    else if (route === 'forgot-password') forgotPasswordView();
    else if (route === 'reset-password') resetPasswordView();
    else if (route === 'akun') accountView();
    else if (route === 'admin') void adminDashboardView();
    else if (route === 'form' && Object.hasOwn(services, key)) {
      const existing = id ? get(id) : list().find(order => order.service === key && order.status === 'draft');
      if (id && existing?.service !== key) missing();
      else if (existing && existing.status !== 'draft') {
        formView({ ...draft(key), values: { ...existing.values }, items: existing.items.map(item => ({ ...item })), delivery: existing.delivery });
      } else formView(existing || draft(key));
    } else if (route === 'review') {
      const order = get(key);
      if (!order) missing();
      else if (order.status === 'draft' && (Object.keys(validate(order)).length || !deliveryQuote(order))) {
        location.replace('#form/' + order.service + '/' + order.id);
        return;
      } else reviewView(order);
    } else if (route === 'whatsapp') {
      const order = get(key);
      if (order?.message) handoffView(order);
      else missing();
    } else if (route === 'riwayat') {
      if (!key) void historyView();
      else void customerOrderDetail(key);
    } else if (route === 'bantuan') page.innerHTML = help(key === 'area');
    else if (section === 'pesan') page.innerHTML = servicePicker();
    else page.innerHTML = home();

    if (moveFocus) {
      window.scrollTo(0, 0);
      page.querySelector('h1')?.focus({ preventScroll: true });
    }
  }

  const deleteDialog = element('delete-dialog');
  let deleteId = '';
  page.addEventListener('click', event => {
    const copy = event.target.closest('[data-copy]');
    const deleteButton = event.target.closest('[data-delete]');
    const signOutButton = event.target.closest('#sign-out');
    const filterButton = event.target.closest('[data-admin-filter]');
    const nextStatusButton = event.target.closest('[data-admin-next]');
    const completeButton = event.target.closest('[data-complete-order]');
    const proofButton = event.target.closest('[data-view-proof]');
    if (copy) {
      const order = get(copy.dataset.copy);
      if (order?.message) copyMessage(order.message);
    }
    if (signOutButton) {
      signOutButton.disabled = true;
      KampusDatabase.signOut().then(() => {
        showToast('Kamu sudah keluar.');
        go('beranda');
      }).catch(error => showToast(error.message || 'Tidak dapat keluar dari akun.'));
    }
    if (filterButton) {
      adminFilter = filterButton.dataset.adminFilter;
      void adminDashboardView();
    }
    if (nextStatusButton) {
      const { orderId, adminNext } = nextStatusButton.dataset;
      nextStatusButton.disabled = true;
      nextStatusButton.textContent = 'Memperbarui…';
      KampusDatabase.setOrderStatus(orderId, adminNext).then(() => {
        showToast('Status pesanan diperbarui.');
        return adminDashboardView();
      }).catch(error => {
        nextStatusButton.disabled = false;
        nextStatusButton.textContent = adminNext === 'accepted' ? 'Terima pesanan' : 'Mulai proses';
        showToast(error.message || 'Status pesanan gagal diperbarui.');
      });
    }
    if (completeButton) {
      const orderId = completeButton.dataset.completeOrder;
      const pending = proofFiles.get(orderId);
      if (!pending?.file) {
        showToast('Ambil foto bukti pengantaran terlebih dahulu.');
        return;
      }
      completeButton.disabled = true;
      completeButton.textContent = 'Mengunggah foto…';
      void (async () => {
        let uploadedPath = '';
        try {
          const compressed = await compressProofPhoto(pending.file);
          uploadedPath = await KampusDatabase.uploadProof(orderId, compressed);
          await KampusDatabase.setOrderStatus(orderId, 'completed', uploadedPath);
          proofFiles.delete(orderId);
          showToast('Pesanan selesai dan foto bukti tersimpan.');
          await adminDashboardView();
        } catch (error) {
          if (uploadedPath) await KampusDatabase.deleteProof(uploadedPath).catch(() => {});
          completeButton.disabled = false;
          completeButton.textContent = 'Foto & selesaikan';
          showToast(error.message || 'Foto atau status pesanan gagal disimpan.');
        }
      })();
    }
    if (proofButton) void showDeliveryProof(proofButton.dataset.viewProof, proofButton.dataset.proofPath, proofButton);
    if (deleteButton) {
      deleteId = deleteButton.dataset.delete;
      deleteDialog.returnValue = '';
      deleteDialog.showModal();
    }
  });
  page.addEventListener('change', event => {
    const input = event.target.closest('[data-proof-input]');
    if (!input) return;
    const orderId = input.dataset.proofInput;
    const file = input.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast('Pilih foto dari kamera atau galeri.');
      input.value = '';
      return;
    }
    const previous = proofFiles.get(orderId);
    if (previous?.previewUrl) URL.revokeObjectURL(previous.previewUrl);
    const previewUrl = URL.createObjectURL(file);
    proofFiles.set(orderId, { file, previewUrl });
    const preview = element('proof-preview-' + orderId);
    const complete = page.querySelector(`[data-complete-order="${orderId}"]`);
    if (preview) {
      preview.src = previewUrl;
      preview.hidden = false;
    }
    if (complete) complete.disabled = false;
  });
  deleteDialog.addEventListener('close', () => {
    if (deleteDialog.returnValue === 'delete' && deleteId) {
      remove(deleteId);
      go('riwayat');
      showToast('Pesanan dihapus dari perangkat ini.');
    }
    deleteId = '';
  });

  window.addEventListener('hashchange', () => render());
  window.addEventListener('storage', event => {
    if ((event.key === 'kampuskirim.orders.v1' || event.key === null) && location.hash === '#riwayat') render(false);
  });
  setDrawer(false, false);
  render(false);
  KampusDatabase.initialize().then(auth => {
    render(false);
    if (auth.recoveryError) showToast(auth.recoveryError);
  });
})();
