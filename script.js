/* ============================================================
   US Small Business Tax Calculator 2025
   ============================================================ */

'use strict';

/* ── State Tax Rates (2025 approximate flat/effective top rates) ── */
const STATE_RATES = {
  AL: 0.05,   AK: 0.00,   AZ: 0.025,  AR: 0.047,  CA: 0.093,
  CO: 0.044,  CT: 0.0699, DE: 0.066,  FL: 0.00,   GA: 0.055,
  HI: 0.11,   ID: 0.058,  IL: 0.0495, IN: 0.0305, IA: 0.057,
  KS: 0.057,  KY: 0.045,  LA: 0.06,   ME: 0.0715, MD: 0.0575,
  MA: 0.05,   MI: 0.0425, MN: 0.0985, MS: 0.05,   MO: 0.048,
  MT: 0.069,  NE: 0.0664, NV: 0.00,   NH: 0.00,   NJ: 0.1075,
  NM: 0.059,  NY: 0.109,  NC: 0.0475, ND: 0.025,  OH: 0.035,
  OK: 0.0475, OR: 0.099,  PA: 0.0307, RI: 0.0599, SC: 0.064,
  SD: 0.00,   TN: 0.00,   TX: 0.00,   UT: 0.0465, VT: 0.0875,
  VA: 0.0575, WA: 0.00,   WV: 0.065,  WI: 0.0765, WY: 0.00,
  DC: 0.1075
};

/* State corporate tax rates */
const STATE_CORP_RATES = {
  AL: 0.065, AK: 0.09,  AZ: 0.048, AR: 0.064, CA: 0.0884,
  CO: 0.044, CT: 0.075, DE: 0.085, FL: 0.055, GA: 0.055,
  HI: 0.064, ID: 0.058, IL: 0.095, IN: 0.042, IA: 0.085,
  KS: 0.07,  KY: 0.05,  LA: 0.075, ME: 0.084, MD: 0.085,
  MA: 0.08,  MI: 0.06,  MN: 0.098, MS: 0.05,  MO: 0.04,
  MT: 0.068, NE: 0.075, NV: 0.00,  NH: 0.077, NJ: 0.09,
  NM: 0.058, NY: 0.065, NC: 0.025, ND: 0.042, OH: 0.00,
  OK: 0.04,  OR: 0.076, PA: 0.099, RI: 0.07,  SC: 0.05,
  SD: 0.00,  TN: 0.065, TX: 0.00,  UT: 0.048, VT: 0.085,
  VA: 0.06,  WA: 0.00,  WV: 0.065, WI: 0.079, WY: 0.00,
  DC: 0.085
};

/* ── 2025 Federal Income Tax Brackets ── */
const BRACKETS_SINGLE = [
  { max: 11925,  rate: 0.10 },
  { max: 48475,  rate: 0.12 },
  { max: 103350, rate: 0.22 },
  { max: 197300, rate: 0.24 },
  { max: 250525, rate: 0.32 },
  { max: 626350, rate: 0.35 },
  { max: Infinity, rate: 0.37 }
];

const BRACKETS_MFJ = [
  { max: 23850,  rate: 0.10 },
  { max: 96950,  rate: 0.12 },
  { max: 206700, rate: 0.22 },
  { max: 394600, rate: 0.24 },
  { max: 501050, rate: 0.32 },
  { max: 751600, rate: 0.35 },
  { max: Infinity, rate: 0.37 }
];

/* 2025 Standard Deductions */
const STD_DEDUCTION = { single: 15000, mfj: 30000 };

/* 2025 SE Tax Wage Base */
const SE_WAGE_BASE   = 176100;
const SE_RATE_FULL   = 0.153;   // 15.3% up to wage base
const SE_RATE_ABOVE  = 0.029;   // 2.9% above wage base

/* QBI Phase-out thresholds 2025 */
const QBI_SSTB_PHASEOUT_SINGLE = { start: 197300, end: 247300 };
const QBI_SSTB_PHASEOUT_MFJ    = { start: 394600, end: 494600 };

/* ── Helper: format currency ── */
function fmt(n) {
  if (n === null || n === undefined || isNaN(n)) return '$0';
  return new Intl.NumberFormat('en-US', {
    style: 'currency', currency: 'USD', maximumFractionDigits: 0
  }).format(Math.round(n));
}

function fmtPct(n) {
  return (n * 100).toFixed(1) + '%';
}

function num(id) {
  const el = document.getElementById(id);
  if (!el) return 0;
  const v = parseFloat(el.value);
  return isNaN(v) ? 0 : v;
}

function sel(id) {
  const el = document.getElementById(id);
  return el ? el.value : '';
}

/* ── Federal Income Tax Calculator ── */
function calcFederalTax(taxableIncome, filingStatus) {
  const brackets = filingStatus === 'mfj' ? BRACKETS_MFJ : BRACKETS_SINGLE;
  let tax = 0;
  let prev = 0;
  for (const b of brackets) {
    if (taxableIncome <= prev) break;
    const slice = Math.min(taxableIncome, b.max) - prev;
    tax += slice * b.rate;
    prev = b.max;
  }
  return Math.max(0, tax);
}

function effectiveFedRate(taxableIncome, filingStatus) {
  if (taxableIncome <= 0) return 0;
  return calcFederalTax(taxableIncome, filingStatus) / taxableIncome;
}

/* ── SE Tax Calculator ── */
function calcSETax(netProfit) {
  // Net earnings from self-employment = net profit × 0.9235
  const netSE = netProfit * 0.9235;
  if (netSE <= 0) return { seTax: 0, seDeduction: 0, netSE };
  const base   = Math.min(netSE, SE_WAGE_BASE) * SE_RATE_FULL;
  const above  = Math.max(0, netSE - SE_WAGE_BASE) * SE_RATE_ABOVE;
  const seTax  = base + above;
  const seDeduction = seTax * 0.5;
  return { seTax, seDeduction, netSE };
}

/* ── QBI Deduction ── */
function calcQBI(qbi, filingStatus, isSSTB, taxableIncome) {
  if (qbi <= 0) return 0;
  const base = qbi * 0.20;
  if (!isSSTB) return base;
  // SSTB phase-out
  const phaseout = filingStatus === 'mfj' ? QBI_SSTB_PHASEOUT_MFJ : QBI_SSTB_PHASEOUT_SINGLE;
  if (taxableIncome <= phaseout.start) return base;
  if (taxableIncome >= phaseout.end)   return 0;
  const ratio = (taxableIncome - phaseout.start) / (phaseout.end - phaseout.start);
  return base * (1 - ratio);
}

/* ── Tab 1: Self-Employment / LLC Tax ── */
function calcSE() {
  const netProfit    = num('se_net_profit');
  const otherIncome  = num('se_other_income');
  const filingStatus = sel('se_filing_status');
  const stateCode    = sel('se_state');
  const isSSTB       = document.getElementById('se_sstb')?.checked || false;
  const stdDed       = filingStatus === 'mfj' ? STD_DEDUCTION.mfj : STD_DEDUCTION.single;

  if (netProfit <= 0) {
    document.getElementById('se_results').classList.add('hidden');
    return;
  }

  const { seTax, seDeduction } = calcSETax(netProfit);

  // Adjusted gross income
  const agi = netProfit + otherIncome - seDeduction;

  // QBI deduction (20% of net profit after SE deduction, before std deduction)
  const qbiBase    = Math.max(0, netProfit - seDeduction);
  const taxableForQBI = Math.max(0, agi - stdDed);
  const qbiDeduction  = calcQBI(qbiBase, filingStatus, isSSTB, taxableForQBI);

  // Taxable income
  const taxableIncome = Math.max(0, agi - stdDed - qbiDeduction);

  // Federal income tax
  const fedIncomeTax = calcFederalTax(taxableIncome, filingStatus);

  // State tax (applied on AGI minus standard deduction, simplified)
  const stateRate    = STATE_RATES[stateCode] || 0;
  const stateTax     = Math.max(0, (agi - stdDed) * stateRate);

  // Totals
  const totalFederal = seTax + fedIncomeTax;
  const totalAll     = totalFederal + stateTax;
  const effectiveRate = netProfit > 0 ? totalAll / netProfit : 0;
  const takeHome     = netProfit + otherIncome - totalAll;

  // Quarterly (safe harbor: 100% of prior year tax / 4)
  const quarterly = totalFederal / 4;

  // Fill results
  document.getElementById('se_results').classList.remove('hidden');

  document.getElementById('r_se_tax').textContent         = fmt(seTax);
  document.getElementById('r_se_deduction').textContent   = fmt(seDeduction);
  document.getElementById('r_qbi_deduction').textContent  = fmt(qbiDeduction);
  document.getElementById('r_fed_income_tax').textContent = fmt(fedIncomeTax);
  document.getElementById('r_state_tax').textContent      = fmt(stateTax);
  document.getElementById('r_total_federal').textContent  = fmt(totalFederal);
  document.getElementById('r_total_tax').textContent      = fmt(totalAll);
  document.getElementById('r_effective_rate').textContent = fmtPct(effectiveRate);
  document.getElementById('r_take_home').textContent      = fmt(takeHome);
  document.getElementById('r_quarterly').textContent      = fmt(quarterly);

  // Quarterly schedule
  const q1date = 'Apr 15, 2025';
  const q2date = 'Jun 16, 2025';
  const q3date = 'Sep 15, 2025';
  const q4date = 'Jan 15, 2026';
  document.getElementById('q1_amount').textContent = fmt(quarterly);
  document.getElementById('q2_amount').textContent = fmt(quarterly);
  document.getElementById('q3_amount').textContent = fmt(quarterly);
  document.getElementById('q4_amount').textContent = fmt(quarterly);
  document.getElementById('q1_date').textContent   = q1date;
  document.getElementById('q2_date').textContent   = q2date;
  document.getElementById('q3_date').textContent   = q3date;
  document.getElementById('q4_date').textContent   = q4date;

  // QBI note
  const qbiNote = document.getElementById('qbi_note');
  if (isSSTB) {
    const limit = filingStatus === 'mfj' ? QBI_SSTB_PHASEOUT_MFJ : QBI_SSTB_PHASEOUT_SINGLE;
    if (taxableForQBI >= limit.end) {
      qbiNote.textContent = 'QBI deduction fully phased out (SSTB above income limit).';
      qbiNote.className = 'text-sm text-danger';
    } else if (taxableForQBI > limit.start) {
      qbiNote.textContent = 'QBI deduction partially reduced (SSTB phase-out range).';
      qbiNote.className = 'text-sm text-warning';
    } else {
      qbiNote.textContent = 'Full QBI deduction applies.';
      qbiNote.className = 'text-sm text-success';
    }
  } else {
    qbiNote.textContent = 'Full 20% QBI deduction applies (non-SSTB business).';
    qbiNote.className = 'text-sm text-success';
  }

  // Breakdown bar widths
  const total = Math.max(totalAll, 1);
  setBarWidth('bar_se', seTax / total);
  setBarWidth('bar_fed', fedIncomeTax / total);
  setBarWidth('bar_state', stateTax / total);
}

function setBarWidth(id, ratio) {
  const el = document.getElementById(id);
  if (el) el.style.width = Math.min(100, ratio * 100).toFixed(1) + '%';
}

/* ── Tab 2: S-Corp Tax Savings ── */
function calcSCorp() {
  const netProfit    = num('sc_net_profit');
  const salary       = num('sc_salary');
  const filingStatus = sel('sc_filing_status');
  const stateCode    = sel('sc_state');
  const overheadCost = num('sc_overhead');

  if (netProfit <= 0) {
    document.getElementById('sc_results').classList.add('hidden');
    return;
  }

  const stdDed = filingStatus === 'mfj' ? STD_DEDUCTION.mfj : STD_DEDUCTION.single;

  /* --- LLC Scenario --- */
  const llc = calcSETax(netProfit);
  const llcAGI         = netProfit - llc.seDeduction;
  const llcQBI         = Math.max(0, netProfit - llc.seDeduction);
  const llcTaxable4QBI = Math.max(0, llcAGI - stdDed);
  const llcQBIDed      = calcQBI(llcQBI, filingStatus, false, llcTaxable4QBI);
  const llcTaxableInc  = Math.max(0, llcAGI - stdDed - llcQBIDed);
  const llcFedIncome   = calcFederalTax(llcTaxableInc, filingStatus);
  const llcStateTax    = Math.max(0, (llcAGI - stdDed) * (STATE_RATES[stateCode] || 0));
  const llcTotal       = llc.seTax + llcFedIncome + llcStateTax;

  /* --- S-Corp Scenario --- */
  // Payroll taxes on salary: employer + employee = 15.3% up to wage base + 2.9% above
  // S-Corp pays employer half (7.65%), owner pays employee half via W-2
  const salaryForSE    = Math.min(salary, netProfit);
  const employerSS     = Math.min(salaryForSE, SE_WAGE_BASE) * 0.0765 +
                         Math.max(0, salaryForSE - SE_WAGE_BASE) * 0.0145;
  const employeeSS     = employerSS; // symmetric
  const totalPayroll   = employerSS + employeeSS; // total FICA cost

  // Distribution (profit after salary and employer FICA)
  const distribution   = Math.max(0, netProfit - salaryForSE - employerSS);

  // S-Corp owner: W-2 income = salary, no SE tax on distribution
  // Deductible: employer FICA = employer portion
  const scAGI         = netProfit - employerSS; // salary + distribution - employer FICA effectively
  const scQBIDed      = calcQBI(distribution, filingStatus, false, Math.max(0, scAGI - stdDed));
  const scTaxableInc  = Math.max(0, scAGI - stdDed - scQBIDed);
  const scFedIncome   = calcFederalTax(scTaxableInc, filingStatus);
  const scStateTax    = Math.max(0, (scAGI - stdDed) * (STATE_RATES[stateCode] || 0));
  const scTotal       = totalPayroll + scFedIncome + scStateTax + overheadCost;

  const annualSavings = llcTotal - scTotal;
  const netSavings    = annualSavings - overheadCost;

  // Break-even: if savings > overhead we're net positive already; otherwise show at what profit
  const breakevenProfit = overheadCost > 0 ? (overheadCost / 0.1532) + salary : 0;

  document.getElementById('sc_results').classList.remove('hidden');

  document.getElementById('r_sc_llc_total').textContent      = fmt(llcTotal);
  document.getElementById('r_sc_llc_se_tax').textContent     = fmt(llc.seTax);
  document.getElementById('r_sc_llc_income').textContent     = fmt(llcFedIncome + llcStateTax);

  document.getElementById('r_sc_corp_total').textContent     = fmt(scTotal);
  document.getElementById('r_sc_payroll').textContent        = fmt(totalPayroll);
  document.getElementById('r_sc_corp_income').textContent    = fmt(scFedIncome + scStateTax);
  document.getElementById('r_sc_overhead').textContent       = fmt(overheadCost);
  document.getElementById('r_sc_distribution').textContent   = fmt(distribution);

  document.getElementById('r_sc_savings').textContent        = fmt(netSavings);
  document.getElementById('r_sc_savings_raw').textContent    = fmt(annualSavings);

  // Break-even analysis
  const breakEvenEl   = document.getElementById('sc_breakeven_text');
  const breakEvenDot  = document.getElementById('sc_breakeven_dot');
  if (netSavings > 0) {
    breakEvenEl.innerHTML  = `<strong>S-Corp saves you ${fmt(netSavings)}/year</strong> net of accounting overhead.`;
    breakEvenDot.className = 'breakeven-dot good';
  } else if (netSavings < 0) {
    breakEvenEl.innerHTML  = `<strong>S-Corp costs you ${fmt(Math.abs(netSavings))}/year</strong> more than staying as an LLC at this profit level. Break-even profit is around ${fmt(breakevenProfit)}.`;
    breakEvenDot.className = 'breakeven-dot bad';
  } else {
    breakEvenEl.innerHTML  = `S-Corp exactly breaks even at this profit level.`;
    breakEvenDot.className = 'breakeven-dot neutral';
  }

  // Comparison bars
  const maxVal = Math.max(llcTotal, scTotal, 1);
  setBarWidth('sc_bar_llc',  llcTotal / maxVal);
  setBarWidth('sc_bar_scorp', scTotal / maxVal);
}

/* ── Tab 3: C-Corp ── */
function calcCCorp() {
  const profit       = num('cc_profit');
  const stateCode    = sel('cc_state');
  const divPct       = num('cc_div_pct') / 100;
  const filingStatus = sel('cc_filing_status');

  if (profit <= 0) {
    document.getElementById('cc_results').classList.add('hidden');
    return;
  }

  const CORP_FED_RATE = 0.21;
  const stateCorpRate = STATE_CORP_RATES[stateCode] || 0;

  // Corporate tax
  const corpFedTax   = profit * CORP_FED_RATE;
  const corpStateTax = profit * stateCorpRate;
  const corpTotalTax = corpFedTax + corpStateTax;
  const afterCorpTax = profit - corpTotalTax;

  // Dividends distributed
  const dividendAmt  = afterCorpTax * divPct;

  // Qualified dividend rate (based on estimated personal income = dividend itself)
  // 0% for income up to $48,350 single / $96,700 MFJ; 15% up to $533,400/$600,050; 20% above
  const qdRateThresholds = filingStatus === 'mfj'
    ? { r0: 96700, r15: 600050 }
    : { r0: 48350, r15: 533400 };

  let qdRate;
  if (dividendAmt <= qdRateThresholds.r0) qdRate = 0;
  else if (dividendAmt <= qdRateThresholds.r15) qdRate = 0.15;
  else qdRate = 0.20;

  const personalDivTax  = dividendAmt * qdRate;
  const totalTaxBurden  = corpTotalTax + personalDivTax;
  const effectiveRate   = profit > 0 ? totalTaxBurden / profit : 0;
  const ownerTakeHome   = afterCorpTax - personalDivTax;

  document.getElementById('cc_results').classList.remove('hidden');

  document.getElementById('r_cc_fed_corp').textContent      = fmt(corpFedTax);
  document.getElementById('r_cc_state_corp').textContent    = fmt(corpStateTax);
  document.getElementById('r_cc_after_corp').textContent    = fmt(afterCorpTax);
  document.getElementById('r_cc_dividends').textContent     = fmt(dividendAmt);
  document.getElementById('r_cc_div_tax').textContent       = fmt(personalDivTax);
  document.getElementById('r_cc_total_burden').textContent  = fmt(totalTaxBurden);
  document.getElementById('r_cc_effective').textContent     = fmtPct(effectiveRate);
  document.getElementById('r_cc_takehome').textContent      = fmt(ownerTakeHome);
  document.getElementById('r_cc_qdrate').textContent        = fmtPct(qdRate);
  document.getElementById('r_cc_state_rate').textContent    = fmtPct(stateCorpRate);
}

/* ── Tab 4: Deductions Tracker ── */
function calcDeductions() {
  const netProfit    = num('ded_net_profit');
  const filingStatus = sel('ded_filing_status');

  // Home office
  const homeOfficeSqft  = num('ded_home_sqft');
  const totalHomeSqft   = num('ded_home_total_sqft');
  const homeMonthlyCost = num('ded_home_monthly');
  const homeOfficeUse   = (totalHomeSqft > 0) ? homeOfficeSqft / totalHomeSqft : 0;
  const homeOfficeAnnual = homeOfficeUse * homeMonthlyCost * 12;
  // Simplified method: $5/sqft up to 300 sqft
  const homeOfficeSimplified = Math.min(homeOfficeSqft, 300) * 5;
  const homeOfficeDed = Math.max(homeOfficeAnnual, homeOfficeSimplified);

  // Vehicle mileage
  const businessMiles = num('ded_miles');
  const MILEAGE_RATE  = 0.67; // 2024 IRS standard mileage rate
  const vehicleDed    = businessMiles * MILEAGE_RATE;

  // Health insurance
  const healthIns = num('ded_health_insurance');

  // SEP-IRA
  const sepPct         = 0.25;
  const sepMax         = 69000;
  const netSEForSEP    = Math.max(0, netProfit - calcSETax(netProfit).seDeduction);
  const sepContrib     = num('ded_sep_ira');
  const sepMaxAllowed  = Math.min(netSEForSEP * sepPct, sepMax);

  // SIMPLE IRA
  const simpleElective = Math.min(num('ded_simple_ira'), 16000);
  const simpleCatchup  = num('ded_simple_catchup') > 0 ? Math.min(num('ded_simple_catchup'), 3500) : 0;
  const simpleDed      = simpleElective + simpleCatchup;

  // Other deductions
  const softwareDed    = num('ded_software');
  const travelDed      = num('ded_travel');
  const mealsDed       = num('ded_meals') * 0.50; // 50% deductible
  const phonesDed      = num('ded_phone');
  const marketingDed   = num('ded_marketing');
  const otherDed       = num('ded_other');

  const totalDeductions = homeOfficeDed + vehicleDed + healthIns + sepContrib +
                          simpleDed + softwareDed + travelDed + mealsDed +
                          phonesDed + marketingDed + otherDed;

  const reducedProfit = Math.max(0, netProfit - totalDeductions);

  // Tax without deductions
  const { seTax: seNoDeduct } = calcSETax(netProfit);
  const stdDed    = filingStatus === 'mfj' ? STD_DEDUCTION.mfj : STD_DEDUCTION.single;
  const agiNo     = netProfit - seNoDeduct;
  const qbiNo     = Math.max(0, netProfit - seNoDeduct) * 0.20;
  const taxableNo = Math.max(0, agiNo - stdDed - qbiNo);
  const fedTaxNo  = calcFederalTax(taxableNo, filingStatus) + seNoDeduct;

  // Tax with deductions
  const { seTax: seWithDeduct } = calcSETax(reducedProfit);
  const agiWith   = reducedProfit - seWithDeduct;
  const qbiWith   = Math.max(0, reducedProfit - seWithDeduct) * 0.20;
  const taxableWith = Math.max(0, agiWith - stdDed - qbiWith);
  const fedTaxWith = calcFederalTax(taxableWith, filingStatus) + seWithDeduct;

  const taxSaved = Math.max(0, fedTaxNo - fedTaxWith);

  document.getElementById('ded_results').classList.remove('hidden');

  document.getElementById('r_ded_home').textContent         = fmt(homeOfficeDed);
  document.getElementById('r_ded_vehicle').textContent      = fmt(vehicleDed);
  document.getElementById('r_ded_health').textContent       = fmt(healthIns);
  document.getElementById('r_ded_sep').textContent          = fmt(sepContrib);
  document.getElementById('r_ded_sep_max').textContent      = fmt(sepMaxAllowed);
  document.getElementById('r_ded_simple').textContent       = fmt(simpleDed);
  document.getElementById('r_ded_software').textContent     = fmt(softwareDed);
  document.getElementById('r_ded_travel').textContent       = fmt(travelDed);
  document.getElementById('r_ded_meals').textContent        = fmt(mealsDed);
  document.getElementById('r_ded_phone').textContent        = fmt(phonesDed);
  document.getElementById('r_ded_marketing').textContent    = fmt(marketingDed);
  document.getElementById('r_ded_other').textContent        = fmt(otherDed);
  document.getElementById('r_ded_total').textContent        = fmt(totalDeductions);
  document.getElementById('r_ded_reduced_profit').textContent = fmt(reducedProfit);
  document.getElementById('r_ded_tax_saved').textContent    = fmt(taxSaved);

  // SEP-IRA warning
  const sepWarnEl = document.getElementById('sep_warning');
  if (sepContrib > sepMaxAllowed) {
    sepWarnEl.textContent = `Warning: SEP-IRA contribution exceeds the maximum allowed of ${fmt(sepMaxAllowed)}. Excess contributions may be subject to a 10% penalty.`;
    sepWarnEl.classList.remove('hidden');
  } else {
    sepWarnEl.classList.add('hidden');
  }
}

/* ── Tab Switching ── */
function initTabs() {
  const tabBtns   = document.querySelectorAll('.tab-btn');
  const tabPanels = document.querySelectorAll('.tab-panel');

  tabBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.tab;
      tabBtns.forEach(b => b.classList.remove('active'));
      tabPanels.forEach(p => p.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById(target)?.classList.add('active');
    });
  });
}

/* ── Auto-calculate on input change ── */
function initAutoCalc() {
  document.querySelectorAll('#tab1 input, #tab1 select').forEach(el => {
    el.addEventListener('input', calcSE);
    el.addEventListener('change', calcSE);
  });

  document.querySelectorAll('#tab2 input, #tab2 select').forEach(el => {
    el.addEventListener('input', calcSCorp);
    el.addEventListener('change', calcSCorp);
  });

  document.querySelectorAll('#tab3 input, #tab3 select').forEach(el => {
    el.addEventListener('input', calcCCorp);
    el.addEventListener('change', calcCCorp);
  });

  document.querySelectorAll('#tab4 input, #tab4 select').forEach(el => {
    el.addEventListener('input', calcDeductions);
    el.addEventListener('change', calcDeductions);
  });
}

/* ── Sync net profit across tabs ── */
function syncProfit() {
  const profitInput = document.getElementById('se_net_profit');
  if (!profitInput) return;
  profitInput.addEventListener('input', () => {
    const v = profitInput.value;
    ['sc_net_profit', 'cc_profit', 'ded_net_profit'].forEach(id => {
      const el = document.getElementById(id);
      if (el && !el._userModified) el.value = v;
    });
  });

  ['sc_net_profit', 'cc_profit', 'ded_net_profit'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.addEventListener('input', () => { el._userModified = true; });
  });
}

/* ── Copy results button ── */
function initCopyButtons() {
  document.querySelectorAll('.btn-copy').forEach(btn => {
    btn.addEventListener('click', () => {
      const targetId = btn.dataset.copyTarget;
      const el = document.getElementById(targetId);
      if (!el) return;
      const text = el.innerText;
      navigator.clipboard.writeText(text).then(() => {
        btn.textContent = 'Copied!';
        setTimeout(() => { btn.textContent = 'Copy Results'; }, 2000);
      });
    });
  });
}

/* ── Init ── */
document.addEventListener('DOMContentLoaded', () => {
  initTabs();
  initAutoCalc();
  syncProfit();
  initCopyButtons();

  // Trigger initial calc with defaults
  calcSE();
  calcSCorp();
  calcCCorp();
  calcDeductions();
});
