import React, { useState } from 'react';
import { Area, CartesianGrid, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { EnvironmentAnalysis } from '../../types';
import { GlassCard } from '../ui/GlassPrimitives';

const TITLES = { temperature: 'Suhu', humidity: 'Kelembapan', wetness: 'Kebasahan pelat', light: 'Kondisi cahaya' } as const;
const LABELS = { rendah: 'Tidak nyaman', sedang: 'Cukup nyaman', tinggi: 'Nyaman' };
const COLORS = { rendah: '#f97316', sedang: '#eab308', tinggi: '#10b981' };
const fmt = (value: number, digits = 2) => value.toLocaleString('id-ID', { maximumFractionDigits: digits });

export const FuzzyAnalysisPanel: React.FC<{ analysis: EnvironmentAnalysis }> = ({ analysis }) => {
  const [expanded, setExpanded] = useState(false);
  const fuzzy = analysis.fuzzy;
  if (!fuzzy) return (
    <GlassCard className="p-4">
      <h3 className="heading-navy text-base font-bold">Fuzzy Logic Mamdani</h3>
      <p className="mt-2 text-sm text-muted-glass">Data tidak lengkap untuk inferensi fuzzy. Indeks yang tersedia menggunakan metode pembanding Rule-Based.</p>
    </GlassCard>
  );
  const values = {
    temperature: `${fmt(fuzzy.inputs.temperature)} °C`,
    humidity: `${fmt(fuzzy.inputs.humidity)}%`,
    wetness: `${fmt(fuzzy.inputs.wetness, 0)} ADC`,
    light: fuzzy.inputs.lightState,
  };
  const active = expanded ? fuzzy.activeRules : fuzzy.activeRules.slice(0, 8);

  return (
    <section aria-label="Detail perhitungan Fuzzy Mamdani" className="space-y-3.5">
      <GlassCard className="p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="heading-navy text-lg font-bold">Fuzzy Logic Mamdani</h3>
            <p className="text-xs text-muted-glass">MIN–MAX · Centroid diskret · {fuzzy.modelVersion}</p>
          </div>
          <span className="rounded-full bg-indigo-500/15 px-3 py-1.5 text-xs font-semibold text-indigo-700 dark:text-indigo-200">
            {fuzzy.activeRuleCount}/{fuzzy.ruleCount} aturan aktif
          </span>
        </div>
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {[{ title: 'Fuzzy Mamdani', score: fuzzy.score, label: fuzzy.label }, ...(analysis.ruleBased ? [{ title: 'Rule-Based (pembanding)', score: analysis.ruleBased.score, label: analysis.ruleBased.label }] : [])].map((item) => (
            <div key={item.title} className="glass-panel rounded-xl p-4">
              <div className="text-xs font-semibold text-muted-glass">{item.title}</div>
              <p className="heading-navy mt-2 text-3xl font-bold tabular-nums">{fmt(item.score)}<span className="text-sm font-normal"> /100</span></p>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-400/25">
                <div className="h-full rounded-full bg-indigo-500" style={{width: `${item.score}%`}} />
              </div>
              <p className="mt-2 text-sm font-semibold text-muted-glass">{item.label}</p>
            </div>
          ))}
        </div>
        <p className="mt-3 text-xs leading-relaxed text-muted-glass">
          Kedua metode menggunakan aturan berbeda. Selisih skor bukan bukti peningkatan akurasi. Klasifikasi deskriptif lingkungan tetap berasal dari aturan sensor.
        </p>
      </GlassCard>

      <GlassCard className="p-4 sm:p-5">
        <h3 className="heading-navy text-base font-bold">Fuzzifikasi input</h3>
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {(Object.keys(TITLES) as Array<keyof typeof TITLES>).map((input) => (
            <div className="glass-panel rounded-xl p-3" key={input}>
              <p className="text-xs font-semibold text-muted-glass">{TITLES[input]}</p>
              <p className="heading-navy my-2 text-xl font-bold tabular-nums">{values[input]}</p>
              <div className="space-y-2">
                {Object.entries(fuzzy.memberships[input]).map(([label, value]) => (
                  <div key={label}>
                    <div className="flex justify-between gap-2 text-xs capitalize">
                      <span>{label}</span><span className="tabular-nums">{fmt(value, 4)}</span>
                    </div>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-400/25">
                      <div className="h-full rounded-full bg-sky-500" style={{ width: `${value * 100}%` }} />
                    </div>
                  </div>
                ))}
              </div>
              {input === 'light' && <p className="mt-2 text-xs text-muted-glass">{fuzzy.inputs.lightMode === 'legacy' ? 'Mode lama: kedua aturan cahaya netral, bukan hasil pembacaan.' : 'Cahaya sebagai konteks; bukan pengukur kenyamanan.'}</p>}
            </div>
          ))}
        </div>
      </GlassCard>

      <GlassCard className="p-4 sm:p-5">
        <h3 className="heading-navy text-base font-bold">Inferensi: aturan aktif</h3>
        <p className="mt-1 text-xs text-muted-glass">α = min(μ suhu, μ kelembapan, μ kebasahan, μ cahaya). Urutan berdasarkan kekuatan aturan.</p>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[580px] text-left text-xs">
            <thead><tr className="border-b border-slate-400/30 text-muted-glass">
              {['Rule','Suhu','RH','Pelat','Cahaya','Output','α'].map(v=><th className="p-2" key={v}>{v}</th>)}
            </tr></thead>
            <tbody>
              {active.map(rule => (
                <tr key={rule.id} className="border-b border-slate-400/20">
                  {[rule.id,rule.temperature,rule.humidity,rule.wetness,rule.light,LABELS[rule.output as keyof typeof LABELS],fmt(rule.strength,4)].map((v,i)=><td className="p-2 capitalize tabular-nums" key={i}>{v}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {fuzzy.activeRules.length > 8 && <button className="glass-btn-secondary mt-3 text-xs" type="button" onClick={()=>setExpanded(v=>!v)}>{expanded ? 'Tampilkan 8 teratas' : `Tampilkan semua ${fuzzy.activeRuleCount} aturan aktif`}</button>}
      </GlassCard>

      <GlassCard className="p-4 sm:p-5">
        <h3 className="heading-navy text-base font-bold">Agregasi dan defuzzifikasi</h3>
        <div className="mt-3 grid grid-cols-3 gap-2">
          {(Object.keys(LABELS) as Array<keyof typeof LABELS>).map(key => <div key={key} className="glass-panel rounded-lg p-2 sm:p-3">
            <p className="text-xs text-muted-glass">{LABELS[key]}</p>
            <p className="mt-1 text-lg font-bold tabular-nums" style={{color:COLORS[key]}}>{fmt(fuzzy.outputStrengths[key],4)}</p>
          </div>)}
        </div>
        <div className="mt-4 h-64 sm:h-72">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={fuzzy.centroid.curve} margin={{top:8,right:15,bottom:8,left:0}}>
              <CartesianGrid strokeDasharray="4 4" stroke="#94a3b8" opacity={0.3}/>
              <XAxis dataKey="z" type="number" domain={[0,100]} tick={{fontSize:11,fill:'#64748b'}}/>
              <YAxis type="number" domain={[0,1]} width={38} tick={{fontSize:11,fill:'#64748b'}}/>
              <Tooltip labelFormatter={v=>`Skor z = ${v}`} formatter={(value: number, name: string) => [fmt(value,4),name]}/>
              <Line dataKey="rendah" name="Tidak nyaman" stroke={COLORS.rendah} dot={false} isAnimationActive={false}/>
              <Line dataKey="sedang" name="Cukup nyaman" stroke={COLORS.sedang} dot={false} isAnimationActive={false}/>
              <Line dataKey="tinggi" name="Nyaman" stroke={COLORS.tinggi} dot={false} isAnimationActive={false}/>
              <Area dataKey="aggregated" name="Agregasi MAX" fill="#6366f1" fillOpacity={0.18} stroke="#6366f1" strokeWidth={2} isAnimationActive={false}/>
              <ReferenceLine x={fuzzy.score} stroke="#6366f1" strokeWidth={2} strokeDasharray="5 3"/>
            </ComposedChart>
          </ResponsiveContainer>
        </div>
        <div className="flex flex-wrap gap-3 text-xs text-muted-glass">
          {(Object.keys(LABELS) as Array<keyof typeof LABELS>).map(key=><span className="inline-flex items-center gap-1.5" key={key}><i className="h-2 w-2 rounded-full" style={{background:COLORS[key]}}/>{LABELS[key]}</span>)}
          <span className="inline-flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-indigo-500"/>Agregasi MAX / garis centroid</span>
        </div>
        <div className="mt-4 rounded-xl bg-indigo-500/10 p-3 text-sm tabular-nums">
          <p className="font-semibold">Centroid = Σ(z × μ) / Σμ</p>
          <p className="mt-1 break-words">{fmt(fuzzy.centroid.numerator,4)} / {fmt(fuzzy.centroid.denominator,4)} = <strong>{fmt(fuzzy.score)} /100</strong></p>
          <p className="mt-1 text-xs text-muted-glass">Sampel z = 0–100, interval {fuzzy.centroid.step}. Pembulatan hanya untuk tampilan.</p>
        </div>
      </GlassCard>
    </section>
  );
};
