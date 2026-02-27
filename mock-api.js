(function () {
  const STORAGE_KEY = 'purps_state_v1';
  const SESSION_KEY = 'purps_session_user_id';

  const COIN_SEED = [
    { name: 'Crystal', price: 5 },
    { name: 'Liora', price: 10 },
    { name: 'Valora', price: 25 },
    { name: 'Solstice', price: 50 },
    { name: 'Aureum', price: 100 },
    { name: 'Veyron', price: 125 },
    { name: 'Celestia', price: 250 },
    { name: 'Opalis', price: 375 },
    { name: 'Zenithra', price: 500 },
    { name: 'Novaris', price: 625 },
    { name: 'Luminar', price: 750 },
    { name: 'Stellar', price: 875 },
    { name: 'Astra', price: 1000 },
    { name: 'Nebiros', price: 1250 },
    { name: 'Elysium', price: 1500 },
    { name: 'Aurion', price: 1750 },
    { name: 'Imperium', price: 2000 },
    { name: 'Solara', price: 2250 },
    { name: 'Astralis', price: 2500 }
  ];

  function seedState() {
    const users = [
      {
        id: 1,
        username: 'Admin',
        password: 'AdminAccount123',
        phone: '12345',
        balance: 0,
        is_admin: 1,
        created_at: new Date().toISOString()
      }
    ];

    const coins = COIN_SEED.map((coin, index) => ({
      id: index + 1,
      name: coin.name,
      start_price: coin.price,
      current_price: coin.price,
      created_at: new Date().toISOString()
    }));

    return {
      users,
      coins,
      portfolio: [],
      transactions: [],
      withdrawals: [],
      ids: {
        user: 2,
        transaction: 1,
        withdrawal: 1
      }
    };
  }

  function readState() {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const initial = seedState();
      writeState(initial);
      return initial;
    }

    try {
      const parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.users) || !Array.isArray(parsed.coins)) {
        const fallback = seedState();
        writeState(fallback);
        return fallback;
      }
      return parsed;
    } catch {
      const fallback = seedState();
      writeState(fallback);
      return fallback;
    }
  }

  function writeState(state) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  function getSessionUserId() {
    return Number(localStorage.getItem(SESSION_KEY) || 0);
  }

  function setSessionUserId(userId) {
    localStorage.setItem(SESSION_KEY, String(userId));
  }

  function clearSession() {
    localStorage.removeItem(SESSION_KEY);
  }

  function createResponse(status, payload) {
    return {
      ok: status >= 200 && status < 300,
      status,
      json: async function () {
        return payload;
      }
    };
  }

  function parseBody(options) {
    if (!options || !options.body) {
      return {};
    }
    try {
      return JSON.parse(options.body);
    } catch {
      return {};
    }
  }

  function getCurrentUser(state) {
    const userId = getSessionUserId();
    return state.users.find((user) => user.id === userId) || null;
  }

  function requireAuth(state) {
    const user = getCurrentUser(state);
    if (!user) {
      return { error: createResponse(401, { error: 'Nicht authentifiziert' }) };
    }
    return { user };
  }

  function requireAdmin(state) {
    const auth = requireAuth(state);
    if (auth.error) {
      return auth;
    }
    if (auth.user.is_admin !== 1) {
      return { error: createResponse(403, { error: 'Keine Berechtigung' }) };
    }
    return auth;
  }

  function getMultipliers(startPrice) {
    if (startPrice >= 100) {
      return { buy: 1.04, sell: 0.95 };
    }
    return { buy: 1.02, sell: 0.97 };
  }

  async function handleMockRequest(path, options) {
    const method = ((options && options.method) || 'GET').toUpperCase();
    const body = parseBody(options);
    const state = readState();

    if (path === '/api/register' && method === 'POST') {
      const username = (body.username || '').trim();
      const password = (body.password || '').trim();
      const phone = (body.phone || '').trim();

      if (!username || !password || !phone) {
        return createResponse(400, { error: 'Alle Felder sind erforderlich' });
      }
      if (!/^\d{5}$/.test(phone)) {
        return createResponse(400, { error: 'Telefonnummer muss 5 Ziffern sein' });
      }
      if (state.users.some((u) => u.username === username || u.phone === phone)) {
        return createResponse(400, { error: 'Benutzername oder Telefonnummer existiert bereits' });
      }

      state.users.push({
        id: state.ids.user++,
        username,
        password,
        phone,
        balance: 0,
        is_admin: 0,
        created_at: new Date().toISOString()
      });
      writeState(state);
      return createResponse(200, { message: 'Registrierung erfolgreich' });
    }

    if (path === '/api/login' && method === 'POST') {
      const username = (body.username || '').trim();
      const password = (body.password || '').trim();
      const phone = (body.phone || '').trim();

      const user = state.users.find((u) => u.username === username && u.phone === phone);
      if (!user || user.password !== password) {
        return createResponse(400, { error: 'Ungültige Anmeldedaten' });
      }

      setSessionUserId(user.id);
      return createResponse(200, { message: 'Login erfolgreich' });
    }

    if (path === '/api/logout' && method === 'POST') {
      clearSession();
      return createResponse(200, { message: 'Logout erfolgreich' });
    }

    if (path === '/api/user' && method === 'GET') {
      const auth = requireAuth(state);
      if (auth.error) {
        return auth.error;
      }
      return createResponse(200, {
        id: auth.user.id,
        username: auth.user.username,
        balance: auth.user.balance,
        is_admin: auth.user.is_admin
      });
    }

    if (path === '/api/coins' && method === 'GET') {
      const sorted = [...state.coins].sort((a, b) => a.current_price - b.current_price);
      return createResponse(200, sorted);
    }

    const coinDetailMatch = path.match(/^\/api\/coin\/(\d+)$/);
    if (coinDetailMatch && method === 'GET') {
      const auth = requireAuth(state);
      if (auth.error) {
        return auth.error;
      }
      const coinId = Number(coinDetailMatch[1]);
      const coin = state.coins.find((c) => c.id === coinId);
      if (!coin) {
        return createResponse(404, { error: 'Coin nicht gefunden' });
      }
      const portfolioEntry = state.portfolio.find((p) => p.user_id === auth.user.id && p.coin_id === coinId);
      return createResponse(200, {
        ...coin,
        userAmount: portfolioEntry ? portfolioEntry.amount : 0
      });
    }

    if (path === '/api/buy-coin' && method === 'POST') {
      const auth = requireAuth(state);
      if (auth.error) {
        return auth.error;
      }

      const coinId = Number(body.coinId);
      const coin = state.coins.find((c) => c.id === coinId);
      if (!coin) {
        return createResponse(404, { error: 'Coin nicht gefunden' });
      }

      const multipliers = getMultipliers(coin.start_price);
      const buyPrice = coin.current_price * multipliers.buy;

      if (auth.user.balance < buyPrice) {
        return createResponse(400, { error: 'Unzureichende Balance' });
      }

      auth.user.balance -= buyPrice;
      const portfolioEntry = state.portfolio.find((p) => p.user_id === auth.user.id && p.coin_id === coinId);
      if (portfolioEntry) {
        portfolioEntry.amount += 1;
      } else {
        state.portfolio.push({ user_id: auth.user.id, coin_id: coinId, amount: 1 });
      }

      coin.current_price = coin.current_price * multipliers.buy;
      state.transactions.push({
        id: state.ids.transaction++,
        user_id: auth.user.id,
        coin_id: coinId,
        type: 'buy',
        amount: 1,
        price: buyPrice,
        total: buyPrice,
        created_at: new Date().toISOString()
      });

      writeState(state);
      return createResponse(200, {
        message: 'Coin erfolgreich gekauft',
        newBalance: auth.user.balance,
        newPrice: coin.current_price,
        startPrice: coin.start_price
      });
    }

    if (path === '/api/sell-coin' && method === 'POST') {
      const auth = requireAuth(state);
      if (auth.error) {
        return auth.error;
      }

      const coinId = Number(body.coinId);
      const coin = state.coins.find((c) => c.id === coinId);
      if (!coin) {
        return createResponse(404, { error: 'Coin nicht gefunden' });
      }

      const portfolioEntry = state.portfolio.find((p) => p.user_id === auth.user.id && p.coin_id === coinId);
      if (!portfolioEntry || portfolioEntry.amount < 1) {
        return createResponse(400, { error: 'Coin nicht im Portfolio' });
      }

      const multipliers = getMultipliers(coin.start_price);
      const sellPrice = coin.current_price * multipliers.sell;
      auth.user.balance += sellPrice;
      portfolioEntry.amount -= 1;

      coin.current_price = coin.current_price * multipliers.sell;
      state.transactions.push({
        id: state.ids.transaction++,
        user_id: auth.user.id,
        coin_id: coinId,
        type: 'sell',
        amount: 1,
        price: sellPrice,
        total: sellPrice,
        created_at: new Date().toISOString()
      });

      writeState(state);
      return createResponse(200, {
        message: 'Coin erfolgreich verkauft',
        newBalance: auth.user.balance,
        newPrice: coin.current_price,
        startPrice: coin.start_price
      });
    }

    if (path === '/api/request-withdrawal' && method === 'POST') {
      const auth = requireAuth(state);
      if (auth.error) {
        return auth.error;
      }

      const amount = Number(body.amount);
      const iban = (body.iban || '').trim();
      if (!amount || amount <= 0) {
        return createResponse(400, { error: 'Gültiger Betrag erforderlich' });
      }
      if (!iban) {
        return createResponse(400, { error: 'IBAN erforderlich' });
      }
      if (auth.user.balance < amount) {
        return createResponse(400, { error: 'Unzureichende Balance' });
      }

      auth.user.balance -= amount;
      state.withdrawals.push({
        id: state.ids.withdrawal++,
        user_id: auth.user.id,
        amount,
        iban,
        status: 'pending',
        created_at: new Date().toISOString()
      });
      writeState(state);
      return createResponse(200, { message: 'Auszahlung angefordert', newBalance: auth.user.balance });
    }

    if (path === '/api/admin/accounts' && method === 'GET') {
      const auth = requireAdmin(state);
      if (auth.error) {
        return auth.error;
      }

      const accounts = state.users.map((user) => {
        const coins = state.portfolio
          .filter((p) => p.user_id === user.id && p.amount > 0)
          .map((p) => {
            const coin = state.coins.find((c) => c.id === p.coin_id);
            return coin ? { name: coin.name, amount: p.amount } : null;
          })
          .filter(Boolean);

        return {
          id: user.id,
          username: user.username,
          phone: user.phone,
          balance: user.balance,
          is_admin: user.is_admin,
          coins
        };
      });

      return createResponse(200, accounts);
    }

    if (path === '/api/admin/add-balance' && method === 'POST') {
      const auth = requireAdmin(state);
      if (auth.error) {
        return auth.error;
      }
      const userId = Number(body.userId);
      const amount = Number(body.amount);
      const user = state.users.find((u) => u.id === userId);
      if (!user || !amount || amount <= 0) {
        return createResponse(400, { error: 'Ungültige Anfrage' });
      }
      user.balance += amount;
      writeState(state);
      return createResponse(200, { message: 'Guthaben hinzugefügt' });
    }

    if (path === '/api/admin/remove-balance' && method === 'POST') {
      const auth = requireAdmin(state);
      if (auth.error) {
        return auth.error;
      }
      const userId = Number(body.userId);
      const amount = Number(body.amount);
      const user = state.users.find((u) => u.id === userId);
      if (!user || !amount || amount <= 0) {
        return createResponse(400, { error: 'Ungültige Anfrage' });
      }
      if (user.balance < amount) {
        return createResponse(400, { error: 'Unzureichendes Guthaben' });
      }
      user.balance -= amount;
      writeState(state);
      return createResponse(200, { message: 'Guthaben entfernt' });
    }

    const makeAdminMatch = path.match(/^\/api\/admin\/make-admin\/(\d+)$/);
    if (makeAdminMatch && method === 'POST') {
      const auth = requireAdmin(state);
      if (auth.error) {
        return auth.error;
      }
      const user = state.users.find((u) => u.id === Number(makeAdminMatch[1]));
      if (!user) {
        return createResponse(404, { error: 'Benutzer nicht gefunden' });
      }
      user.is_admin = 1;
      writeState(state);
      return createResponse(200, { message: 'Admin-Rechte vergeben' });
    }

    const removeAdminMatch = path.match(/^\/api\/admin\/remove-admin\/(\d+)$/);
    if (removeAdminMatch && method === 'POST') {
      const auth = requireAdmin(state);
      if (auth.error) {
        return auth.error;
      }
      const user = state.users.find((u) => u.id === Number(removeAdminMatch[1]));
      if (!user) {
        return createResponse(404, { error: 'Benutzer nicht gefunden' });
      }
      user.is_admin = 0;
      writeState(state);
      return createResponse(200, { message: 'Admin-Rechte entfernt' });
    }

    const deleteAccountMatch = path.match(/^\/api\/admin\/delete-account\/(\d+)$/);
    if (deleteAccountMatch && method === 'POST') {
      const auth = requireAdmin(state);
      if (auth.error) {
        return auth.error;
      }

      const userId = Number(deleteAccountMatch[1]);
      if (auth.user.id === userId) {
        return createResponse(400, { error: 'Eigenes Konto kann nicht gelöscht werden' });
      }

      const beforeCount = state.users.length;
      state.users = state.users.filter((u) => u.id !== userId);
      if (state.users.length === beforeCount) {
        return createResponse(404, { error: 'Benutzer nicht gefunden' });
      }

      state.portfolio = state.portfolio.filter((p) => p.user_id !== userId);
      state.transactions = state.transactions.filter((t) => t.user_id !== userId);
      state.withdrawals = state.withdrawals.filter((w) => w.user_id !== userId);

      writeState(state);
      return createResponse(200, { message: 'Konto gelöscht' });
    }

    const resetPasswordMatch = path.match(/^\/api\/admin\/reset-password\/(\d+)$/);
    if (resetPasswordMatch && method === 'POST') {
      const auth = requireAdmin(state);
      if (auth.error) {
        return auth.error;
      }
      const user = state.users.find((u) => u.id === Number(resetPasswordMatch[1]));
      const password = (body.password || '').trim();
      if (!user || !password) {
        return createResponse(400, { error: 'Ungültige Anfrage' });
      }
      user.password = password;
      writeState(state);
      return createResponse(200, { message: 'Passwort geändert' });
    }

    if (path === '/api/admin/withdrawals' && method === 'GET') {
      const auth = requireAdmin(state);
      if (auth.error) {
        return auth.error;
      }
      const pending = state.withdrawals
        .filter((w) => w.status === 'pending')
        .map((w) => {
          const user = state.users.find((u) => u.id === w.user_id);
          return {
            id: w.id,
            user_id: w.user_id,
            username: user ? user.username : 'Unbekannt',
            amount: w.amount,
            iban: w.iban,
            status: w.status,
            created_at: w.created_at
          };
        });
      return createResponse(200, pending);
    }

    const approveWithdrawalMatch = path.match(/^\/api\/admin\/approve-withdrawal\/(\d+)$/);
    if (approveWithdrawalMatch && method === 'POST') {
      const auth = requireAdmin(state);
      if (auth.error) {
        return auth.error;
      }
      const withdrawal = state.withdrawals.find((w) => w.id === Number(approveWithdrawalMatch[1]));
      if (!withdrawal) {
        return createResponse(404, { error: 'Auszahlung nicht gefunden' });
      }
      withdrawal.status = 'approved';
      writeState(state);
      return createResponse(200, { message: 'Auszahlung genehmigt' });
    }

    const rejectWithdrawalMatch = path.match(/^\/api\/admin\/reject-withdrawal\/(\d+)$/);
    if (rejectWithdrawalMatch && method === 'POST') {
      const auth = requireAdmin(state);
      if (auth.error) {
        return auth.error;
      }
      const withdrawal = state.withdrawals.find((w) => w.id === Number(rejectWithdrawalMatch[1]));
      if (!withdrawal) {
        return createResponse(404, { error: 'Auszahlung nicht gefunden' });
      }
      if (withdrawal.status === 'pending') {
        const user = state.users.find((u) => u.id === withdrawal.user_id);
        if (user) {
          user.balance += withdrawal.amount;
        }
      }
      withdrawal.status = 'rejected';
      writeState(state);
      return createResponse(200, { message: 'Auszahlung abgelehnt' });
    }

    return createResponse(404, { error: 'Route nicht gefunden' });
  }

  const useMock =
    window.location.hostname.endsWith('github.io') ||
    window.location.protocol === 'file:';

  window.PurpsApi = {
    fetch: async function (path, options) {
      if (useMock) {
        return handleMockRequest(path, options || {});
      }

      return fetch(path, {
        credentials: 'include',
        ...(options || {})
      });
    }
  };
})();
