// vacanTEE_DS2 wwwroot client script merged with React SPA backend endpoints
(function (global) {
  'use strict';

  const vacanTEEClient = {
    async fetchClinicData() {
      const res = await fetch('/api/clinic-data');
      if (!res.ok) throw new Error('Failed to load clinic metadata.');
      return res.json();
    },
    async runHomeTestReport() {
      const res = await fetch('/Home/Test');
      if (!res.ok) throw new Error('Failed to run /Home/Test.');
      return res.text();
    },
    async runSchedule(requiredDepts, arrivalMins, customSlots) {
      const res = await fetch('/api/schedule', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ requiredDepts, arrivalMins, customSlots }),
      });
      return res.json();
    },
  };

  global.vacanTEE = vacanTEEClient;
})(window);
