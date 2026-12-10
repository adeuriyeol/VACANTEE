import type { ClinicSlot } from '../Models/ClinicSlot.ts';
import type { Engine1Result } from '../Models/Engine1Result.ts';

/**
 * Engine 1: Combinatorics Engine (FCP, Permutations P(n, r), Combinations C(n, r)).
 * Ported from vacanTEE_DS2/Engines/CombinatoricsEngine.cs.
 */
export class CombinatoricsEngine {
  public countFcp(
    slots: ClinicSlot[],
    requiredDepts: string[],
  ): { total: number; explanation: string } {
    let product = 1;
    const parts: string[] = [];

    for (const code of requiredDepts) {
      const count = slots.filter((s) => s.deptCode === code).length;
      product *= count;
      parts.push(`${count} (${code})`);
    }

    const explanation = `${parts.join(' × ')} = ${product} raw combinations`;
    return { total: product, explanation };
  }

  public countPermutations(
    n: number,
    r: number,
  ): { total: number; explanation: string } {
    if (r > n) {
      return {
        total: 0,
        explanation: `r cannot exceed n, where r is ${r} and n is ${n}`,
      };
    }
    if (r <= 0) {
      return { total: 0, explanation: 'At least one procedure is required' };
    }

    let result = 1;
    for (let i = 0; i < r; i++) {
      result *= n - i;
    }

    const explanation = `P(${n}, ${r}) = ${n}! / (${n} - ${r})! = ${result.toLocaleString()}`;
    return { total: result, explanation };
  }

  public countCombinations(
    n: number,
    r: number,
  ): { total: number; explanation: string } {
    if (r > n) {
      return {
        total: 0,
        explanation: `r cannot exceed n, where r is ${r} and n is ${n}`,
      };
    }
    if (r <= 0) {
      return { total: 0, explanation: 'At least one procedure is required' };
    }

    const k = Math.min(r, n - r);
    let result = 1;
    for (let i = 1; i <= k; i++) {
      result = (result * (n - k + i)) / i;
    }

    const rounded = Math.round(result);
    const explanation = `C(${n}, ${r}) = ${n}! / (${r}! × (${n} - ${r})!) = ${rounded.toLocaleString()} unordered subsets`;
    return { total: rounded, explanation };
  }

  public generatePermutations(slots: ClinicSlot[], r: number): ClinicSlot[][] {
    const results: ClinicSlot[][] = [];
    const current: ClinicSlot[] = [];
    const used = new Array<boolean>(slots.length).fill(false);

    const build = () => {
      if (current.length === r) {
        results.push([...current]);
        return;
      }

      for (let i = 0; i < slots.length; i++) {
        if (used[i]) continue;
        used[i] = true;
        current.push(slots[i]);
        build();
        used[i] = false;
        current.pop();
      }
    };

    build();
    return results;
  }

  public isValid(
    sequence: ClinicSlot[],
    requiredDepts: string[],
    arrivalMins: number,
  ): boolean {
    for (let k = 0; k < sequence.length; k++) {
      if (sequence[k].deptCode !== requiredDepts[k]) return false;

      if (k === 0) {
        if (sequence[0].startMins < arrivalMins) return false;
      } else {
        const prev = sequence[k - 1];
        const prevEnd = prev.startMins + prev.durationMins;
        if (sequence[k].startMins < prevEnd) return false;
      }
    }
    return true;
  }

  public run(
    allSlots: ClinicSlot[],
    requiredDepts: string[],
    arrivalMins: number,
  ): Engine1Result {
    const startTime = performance.now();

    if (!requiredDepts || requiredDepts.length === 0) {
      return {
        status: 'ERROR',
        errorMessage: 'At least one procedure is required (r=0).',
        fcpCalculation: '',
        fcpTotal: 0,
        permutationCalculation: '',
        permutationTotal: 0,
        combinationCalculation: '',
        combinationTotal: 0,
        eligibleSlotCount: 0,
        validCount: 0,
        validSchedules: [],
        elapsedMs: Math.round((performance.now() - startTime) * 100) / 100,
      };
    }

    if (arrivalMins < 0 || arrivalMins >= 24 * 60) {
      return {
        status: 'ERROR',
        errorMessage: `Arrival time must be between 00:00 and 23:59, but was ${arrivalMins} mins.`,
        fcpCalculation: '',
        fcpTotal: 0,
        permutationCalculation: '',
        permutationTotal: 0,
        combinationCalculation: '',
        combinationTotal: 0,
        eligibleSlotCount: 0,
        validCount: 0,
        validSchedules: [],
        elapsedMs: Math.round((performance.now() - startTime) * 100) / 100,
      };
    }

    const deptSet = new Set(requiredDepts);
    const slots = allSlots.filter(
      (s) => deptSet.has(s.deptCode) && s.startMins >= arrivalMins,
    );

    const r = requiredDepts.length;
    const n = slots.length;

    if (r > n) {
      return {
        status: 'ERROR',
        errorMessage: `r cannot exceed n, where r is ${r} and n is ${n}.`,
        fcpCalculation: '',
        fcpTotal: 0,
        permutationCalculation: '',
        permutationTotal: 0,
        combinationCalculation: '',
        combinationTotal: 0,
        eligibleSlotCount: n,
        validCount: 0,
        validSchedules: [],
        elapsedMs: Math.round((performance.now() - startTime) * 100) / 100,
      };
    }

    const fcp = this.countFcp(slots, requiredDepts);
    const perm = this.countPermutations(n, r);
    const comb = this.countCombinations(n, r);

    const validSchedules: ClinicSlot[][] = [];
    if (perm.total <= 250_000) {
      const all = this.generatePermutations(slots, r);
      for (const seq of all) {
        if (this.isValid(seq, requiredDepts, arrivalMins)) {
          validSchedules.push(seq);
        }
      }
    } else {
      const current: ClinicSlot[] = [];
      const used = new Array<boolean>(slots.length).fill(false);
      const backtrackPruned = (k: number) => {
        if (k === r) {
          validSchedules.push([...current]);
          return;
        }
        const targetDept = requiredDepts[k];
        const minStart =
          k === 0
            ? arrivalMins
            : current[k - 1].startMins + current[k - 1].durationMins;
        for (let i = 0; i < slots.length; i++) {
          if (used[i]) continue;
          if (slots[i].deptCode !== targetDept) continue;
          if (slots[i].startMins < minStart) continue;
          used[i] = true;
          current.push(slots[i]);
          backtrackPruned(k + 1);
          used[i] = false;
          current.pop();
        }
      };
      backtrackPruned(0);
    }

    const elapsedMs = Math.round((performance.now() - startTime) * 100) / 100;

    return {
      status: 'SUCCESS',
      errorMessage: null,
      fcpCalculation: fcp.explanation,
      fcpTotal: fcp.total,
      permutationCalculation: `${perm.explanation} → ${validSchedules.length} non-overlapping valid sequences`,
      permutationTotal: perm.total,
      combinationCalculation: comb.explanation,
      combinationTotal: comb.total,
      eligibleSlotCount: n,
      validCount: validSchedules.length,
      validSchedules,
      elapsedMs,
    };
  }
}
