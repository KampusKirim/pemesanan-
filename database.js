'use strict';

window.KampusDatabase = (() => {
  const config = window.KAMPUSKIRIM_DATABASE ?? {};
  const supabaseUrl = String(config.supabaseUrl ?? '').trim().replace(/\/+$/, '');
  const anonKey = String(config.anonKey ?? '').trim();
  const sessionKey = 'kampuskirim.supabase.session.v1';
  const pendingSaves = new Map();
  let session = readSession();
  let adminState = null;
  let roleCheckError = '';
  let refreshPromise;

  function readSession() {
    try {
      const value = JSON.parse(localStorage.getItem(sessionKey) || 'null');
      return value?.access_token && value?.user ? value : null;
    } catch {
      return null;
    }
  }

  function writeSession(value, preserveRole = false) {
    session = value;
    if (!preserveRole) {
      adminState = null;
      roleCheckError = '';
    }
    try {
      if (value) localStorage.setItem(sessionKey, JSON.stringify(value));
      else localStorage.removeItem(sessionKey);
    } catch {
      if (value) throw new Error('Browser tidak dapat menyimpan sesi login. Aktifkan penyimpanan situs lalu coba lagi.');
    }
  }

  function isConfigured() {
    return Boolean(supabaseUrl && anonKey);
  }

  async function responseData(response) {
    const raw = await response.text();
    if (!raw) return null;
    try {
      return JSON.parse(raw);
    } catch {
      return raw;
    }
  }

  async function checkedFetch(url, options) {
    const response = await fetch(url, options);
    const data = await responseData(response);
    if (!response.ok) {
      const detail = data?.msg || data?.message || data?.error_description || data?.error ||
        (typeof data === 'string' ? data : '');
      throw new Error(detail || `Supabase mengembalikan status ${response.status}.`);
    }
    return data;
  }

  function headers(token, extra = {}) {
    return {
      apikey: anonKey,
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...extra,
    };
  }

  async function authRequest(path, body) {
    if (!isConfigured()) throw new Error('Supabase belum dikonfigurasi.');
    return checkedFetch(`${supabaseUrl}/auth/v1/${path}`, {
      method: 'POST',
      headers: headers('', { 'Content-Type': 'application/json' }),
      body: JSON.stringify(body),
    });
  }

  function sessionFrom(data) {
    if (!data?.access_token || !data?.user) return null;
    return {
      access_token: data.access_token,
      refresh_token: data.refresh_token,
      expires_at: Math.floor(Date.now() / 1000) + Number(data.expires_in || 3600),
      user: data.user,
    };
  }

  async function validSession() {
    if (!session) return null;
    if (Number(session.expires_at || 0) > Math.floor(Date.now() / 1000) + 60) return session;
    if (refreshPromise) return refreshPromise;
    refreshPromise = (async () => {
      try {
        const data = await authRequest('token?grant_type=refresh_token', { refresh_token: session.refresh_token });
        const renewed = sessionFrom(data);
        if (!renewed) throw new Error('Sesi login tidak dapat diperbarui. Silakan masuk kembali.');
        writeSession(renewed, true);
        return renewed;
      } catch (error) {
        writeSession(null);
        throw error;
      } finally {
        refreshPromise = undefined;
      }
    })();
    return refreshPromise;
  }

  async function apiRequest(path, options = {}, requireAuth = true) {
    if (!isConfigured()) throw new Error('Supabase belum dikonfigurasi.');
    const current = requireAuth ? await validSession() : null;
    if (requireAuth && !current) throw new Error('Silakan masuk untuk melanjutkan.');
    const contentType = options.body instanceof Blob ? {} : { 'Content-Type': 'application/json' };
    return checkedFetch(`${supabaseUrl}${path}`, {
      ...options,
      headers: headers(current?.access_token, { ...contentType, ...(options.headers || {}) }),
    });
  }

  async function signUp(email, password, fullName) {
    const redirectTo = `${location.origin}${location.pathname}`;
    const query = new URLSearchParams({ redirect_to: redirectTo });
    const data = await authRequest(`signup?${query}`, {
      email: email.trim().toLowerCase(), password,
      data: { full_name: fullName.trim() },
    });
    const nextSession = sessionFrom(data);
    if (nextSession) writeSession(nextSession);
    return { user: data?.user || nextSession?.user || null, signedIn: Boolean(nextSession) };
  }

  async function signIn(email, password) {
    const data = await authRequest('token?grant_type=password', {
      email: email.trim().toLowerCase(), password,
    });
    const nextSession = sessionFrom(data);
    if (!nextSession) throw new Error('Login berhasil tetapi sesi tidak diterima. Coba masuk kembali.');
    writeSession(nextSession);
    await refreshAdminState();
    return nextSession.user;
  }

  async function requestPasswordReset(email) {
    const redirectTo = `${location.origin}${location.pathname}`;
    const query = new URLSearchParams({ redirect_to: redirectTo });
    await authRequest(`recover?${query}`, { email: email.trim().toLowerCase() });
  }

  async function updatePassword(password) {
    await apiRequest('/auth/v1/user', {
      method: 'PUT',
      body: JSON.stringify({ password }),
    });
  }

  async function signOut() {
    try {
      if (session) await apiRequest('/auth/v1/logout?scope=local', { method: 'POST' });
    } catch {
      // Clear the local session even when the network is unavailable.
    } finally {
      writeSession(null);
    }
  }

  async function refreshAdminState() {
    const current = await validSession();
    if (!current) {
      adminState = false;
      roleCheckError = '';
      return false;
    }
    try {
      adminState = await apiRequest('/rest/v1/rpc/is_kampuskirim_admin', {
        method: 'POST', body: JSON.stringify({}),
      });
      adminState = adminState === true;
      roleCheckError = '';
      return adminState;
    } catch (error) {
      adminState = false;
      roleCheckError = error.message;
      return false;
    }
  }

  async function initialize() {
    let recoveryError = '';
    try {
      const hash = new URLSearchParams(window.location.hash.slice(1));
      const accessToken = hash.get('access_token');
      const refreshToken = hash.get('refresh_token');
      if (accessToken && refreshToken) {
        const user = await checkedFetch(`${supabaseUrl}/auth/v1/user`, {
          headers: headers(accessToken),
        });
        const isRecovery = hash.get('type') === 'recovery';
        writeSession({
          access_token: accessToken,
          refresh_token: refreshToken,
          expires_at: Math.floor(Date.now() / 1000) + Number(hash.get('expires_in') || 3600),
          user,
        });
        history.replaceState(null, '', `${location.pathname}${location.search}#${isRecovery ? 'reset-password' : 'akun'}`);
      } else if (hash.get('type') === 'recovery') {
        history.replaceState(null, '', `${location.pathname}${location.search}#forgot-password`);
        recoveryError = 'Tautan reset tidak valid atau sudah kedaluwarsa. Minta tautan reset baru.';
      }
    } catch {
      const hash = new URLSearchParams(window.location.hash.slice(1));
      if (hash.get('type') === 'recovery') {
        history.replaceState(null, '', `${location.pathname}${location.search}#forgot-password`);
        recoveryError = 'Tautan reset tidak valid atau sudah kedaluwarsa. Minta tautan reset baru.';
      }
      writeSession(null);
    }
    if (!session) return { user: null, isAdmin: false, error: '', recoveryError };
    try {
      await validSession();
      await refreshAdminState();
    } catch {
      return { user: null, isAdmin: false, error: '', recoveryError };
    }
    return { ...getAuthState(), recoveryError };
  }

  function getAuthState() {
    return { user: session?.user || null, isAdmin: adminState === true, error: roleCheckError };
  }

  async function saveOrder(order) {
    if (!isConfigured()) return { configured: false, saved: false };
    const current = await validSession();
    if (!current) throw new Error('Masuk ke akun sebelum mengirim pesanan.');
    const pending = pendingSaves.get(order.id);
    if (pending) return pending;

    const operation = (async () => {
      const values = order.values ?? {};
      const delivery = order.delivery ?? {};
      const coordinates = point => Number.isFinite(point?.lat) && Number.isFinite(point?.lng)
        ? [point.lat, point.lng] : [null, null];
      const [originLat, originLng] = coordinates(delivery.origin);
      const [destinationLat, destinationLng] = coordinates(delivery.point);
      try {
        await apiRequest('/rest/v1/orders', {
          method: 'POST',
          headers: { Prefer: 'return=minimal' },
          body: JSON.stringify({
            id: order.id,
            customer_id: current.user.id,
            service: order.service,
            status: 'opened',
            client_created_at: order.createdAt ?? null,
            customer_name: values.customer || current.user.user_metadata?.full_name || null,
            customer_phone: values.phone || null,
            pickup_address: values.pickup || null,
            destination_address: values.destination || null,
            origin_lat: originLat,
            origin_lng: originLng,
            destination_lat: destinationLat,
            destination_lng: destinationLng,
            distance_meters: Number.isFinite(delivery.distanceMeters) ? delivery.distanceMeters : null,
            delivery_fee: Number.isFinite(delivery.fee) ? delivery.fee : null,
            admin_phone: order.admin || null,
            payload: { ...order, status: 'opened' },
          }),
        });
        return { configured: true, saved: true };
      } catch (error) {
        if (/duplicate key|already exists/i.test(error.message)) {
          return { configured: true, saved: true, alreadySaved: true };
        }
        throw error;
      }
    })();

    pendingSaves.set(order.id, operation);
    try {
      return await operation;
    } finally {
      if (pendingSaves.get(order.id) === operation) pendingSaves.delete(order.id);
    }
  }

  async function markOrderSent(orderId) {
    if (!isConfigured()) return { configured: false, updated: false };
    if (!/^[a-f0-9]{32}$/.test(orderId)) {
      return { configured: true, updated: false, legacyId: true };
    }
    const pending = pendingSaves.get(orderId);
    if (pending) await pending;
    const updated = await apiRequest('/rest/v1/rpc/mark_order_sent', {
      method: 'POST', body: JSON.stringify({ p_order_id: orderId }),
    });
    return { configured: true, updated: updated === true };
  }

  async function listOrders() {
    const rows = await apiRequest('/rest/v1/orders?select=*&order=created_at.desc');
    return (rows || []).map(row => {
      const payload = row.payload && typeof row.payload === 'object' ? row.payload : {};
      const point = Number.isFinite(row.destination_lat) && Number.isFinite(row.destination_lng)
        ? { lat: row.destination_lat, lng: row.destination_lng } : payload.delivery?.point;
      const origin = Number.isFinite(row.origin_lat) && Number.isFinite(row.origin_lng)
        ? { lat: row.origin_lat, lng: row.origin_lng } : payload.delivery?.origin;
      return {
        ...payload,
        id: row.id,
        service: row.service,
        status: row.status,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
        customerId: row.customer_id,
        customerName: row.customer_name,
        customerPhone: row.customer_phone,
        pickupAddress: row.pickup_address,
        destinationAddress: row.destination_address,
        deliveryProofPath: row.delivery_proof_path,
        completedAt: row.completed_at,
        values: {
          ...(payload.values || {}),
          customer: row.customer_name || payload.values?.customer || '',
          phone: row.customer_phone || payload.values?.phone || '',
          pickup: row.pickup_address || payload.values?.pickup || '',
          destination: row.destination_address || payload.values?.destination || '',
        },
        items: Array.isArray(payload.items) ? payload.items : [],
        delivery: {
          ...(payload.delivery || {}),
          ...(point ? { point } : {}),
          ...(origin ? { origin } : {}),
          ...(Number.isFinite(row.distance_meters) ? { distanceMeters: row.distance_meters } : {}),
          ...(Number.isFinite(row.delivery_fee) ? { fee: row.delivery_fee } : {}),
        },
      };
    });
  }

  async function setOrderStatus(orderId, status, proofPath = '') {
    const body = { status };
    if (proofPath) body.delivery_proof_path = proofPath;
    const rows = await apiRequest(`/rest/v1/orders?id=eq.${encodeURIComponent(orderId)}&select=*`, {
      method: 'PATCH',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify(body),
    });
    if (!Array.isArray(rows) || !rows.length) throw new Error('Pesanan tidak ditemukan atau akses admin tidak tersedia.');
    return rows[0];
  }

  async function uploadProof(orderId, file) {
    const token = await validSession();
    if (!token) throw new Error('Sesi login berakhir. Masuk kembali lalu ulangi.');
    const filename = `${crypto.randomUUID()}.jpg`;
    const path = `${orderId}/${filename}`;
    const encodedPath = path.split('/').map(encodeURIComponent).join('/');
    await apiRequest(`/storage/v1/object/delivery-proofs/${encodedPath}`, {
      method: 'POST',
      headers: { 'Content-Type': file.type || 'image/jpeg', 'x-upsert': 'false' },
      body: file,
    });
    return path;
  }

  async function deleteProof(path) {
    if (!path) return;
    await apiRequest('/storage/v1/object/delivery-proofs', {
      method: 'DELETE', body: JSON.stringify({ prefixes: [path] }),
    });
  }

  async function proofUrl(path) {
    if (!path) return '';
    const encodedPath = path.split('/').map(encodeURIComponent).join('/');
    const data = await apiRequest(`/storage/v1/object/sign/delivery-proofs/${encodedPath}`, {
      method: 'POST', body: JSON.stringify({ expiresIn: 3600 }),
    });
    if (!data?.signedURL) throw new Error('Tautan foto bukti tidak tersedia.');
    return data.signedURL.startsWith('http') ? data.signedURL : `${supabaseUrl}/storage/v1${data.signedURL}`;
  }

  return Object.freeze({
    isConfigured, initialize, getAuthState, signUp, signIn, requestPasswordReset, updatePassword,
    signOut, refreshAdminState,
    saveOrder, markOrderSent, listOrders, setOrderStatus, uploadProof, deleteProof, proofUrl,
  });
})();
