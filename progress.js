const progressStore = (() => {
  const legacyKey = 'math_turbo_3class_by_v1';
  const storeName = 'progress';
  const profileKey = 'learner';

  function count(value) {
    return Number.isSafeInteger(value) && value >= 0 ? value : 0;
  }

  function normalize(profile) {
    const trackedAttempts = count(profile?.trackedAttempts);
    const trackedCorrect = Math.min(count(profile?.trackedCorrect), trackedAttempts);
    const savedMistakes = new Map();
    if (Array.isArray(profile?.savedMistakes)) {
      for (const item of profile.savedMistakes) {
        if (typeof item?.plainText === 'string' && typeof item.displayHTML === 'string'
          && Number.isSafeInteger(item.answer) && typeof item.hint === 'string') {
          savedMistakes.set(item.plainText, item);
        }
      }
    }

    return {
      totalSolved: Math.max(count(profile?.totalSolved), trackedCorrect),
      bestCombo: count(profile?.bestCombo),
      trackedAttempts,
      trackedCorrect,
      savedMistakes: [...savedMistakes.values()]
    };
  }

  function legacyProfile() {
    try {
      return normalize(JSON.parse(localStorage.getItem(legacyKey)));
    } catch {
      return normalize(null);
    }
  }

  let connection;

  function open() {
    if (!connection) {
      connection = new Promise((resolve, reject) => {
        const request = indexedDB.open('math_turbo_3class', 1);
        request.onupgradeneeded = () => request.result.createObjectStore(storeName);
        request.onerror = () => reject(request.error);
        request.onblocked = () => reject(new Error('Progress storage is blocked.'));
        request.onsuccess = () => {
          const database = request.result;
          database.onversionchange = () => {
            database.close();
            connection = undefined;
          };
          resolve(database);
        };
      }).catch(error => {
        connection = undefined;
        throw error;
      });
    }
    return connection;
  }

  async function readAndApply(changes) {
    const database = await open();
    return new Promise((resolve, reject) => {
      const transaction = database.transaction(storeName, changes.length ? 'readwrite' : 'readonly');
      const store = transaction.objectStore(storeName);
      let profile;
      transaction.oncomplete = () => resolve(profile);
      transaction.onabort = () => reject(transaction.error ?? new Error('Progress was not saved.'));

      const request = store.get(profileKey);
      request.onsuccess = () => {
        profile = request.result === undefined ? legacyProfile() : normalize(request.result);
        if (changes.length) {
          changes.forEach(change => change(profile));
          store.put(profile, profileKey);
        }
      };
    });
  }

  return { legacyProfile, readAndApply };
})();
