import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import {
  ArrowDown, ArrowUp, Ban, Bell, Clock, CreditCard, Database, Eye, FilePlus2, FileSignature, Landmark, LifeBuoy, Lock, Plus, Receipt, RotateCcw,
  Save, Scale, Send, ShieldCheck, Store, Trash2, Users, Wifi,
} from 'lucide-react'
import { PageHeader } from '../components'
import { legal } from '../services'
import { useToast } from '../toast'
import { Note, Panel, StatCard, num, when } from '../ayn'
import DataTable from '../../lib/DataTable'
import { Preview } from './Cancellations'

const inp = 'h-9 px-3 rounded-lg border bg-transparent w-full'
const st = { borderColor: 'var(--border)', color: 'var(--text)' }
const small = 'text-[length:calc(12px*var(--fz))]'
const Btn = ({ primary, danger, children, ...rest }) => (
  <button {...rest} className="h-9 px-3 rounded-lg inline-flex items-center gap-2 font-medium disabled:opacity-50 border"
    style={primary ? { background: 'var(--primary)', color: 'var(--primary-fg)', borderColor: 'transparent' } : danger ? { ...st, color: 'var(--danger)' } : st}>{children}</button>
)
const Field = ({ label, hint, children }) => (
  <label className="block space-y-1"><span className={small} style={{ color: 'var(--text2)' }}>{label}</span>{children}
    {hint && <span className="block text-[length:calc(11.5px*var(--fz))]" style={{ color: 'var(--text3)' }}>{hint}</span>}</label>
)

/* The same icons POSMAIN draws for each summary point. */
export const ICONS = {
  contract: FileSignature, store: Store, users: Users, card: CreditCard, refund: RotateCcw, database: Database, lock: Lock, ban: Ban,
  scale: Scale, landmark: Landmark, wifi: Wifi, receipt: Receipt, support: LifeBuoy, bell: Bell, shield: ShieldCheck, clock: Clock,
}
const STATUS = { published: { label: 'In use', color: 'var(--success)' }, draft: { label: 'Draft', color: 'var(--warning)' }, archived: { label: 'Old version', color: 'var(--text3)' } }
const Pill = ({ s }) => <span className="px-2 py-0.5 rounded-full text-[length:calc(11px*var(--fz))] font-medium" style={{ background: 'var(--bg3)', color: STATUS[s]?.color }}>{STATUS[s]?.label ?? s}</span>

/**
 * Ayn → Settings → Terms of use. Versions (the one in use, drafts, old ones) with how many people accepted each;
 * a new version starts as a copy of the newest; Arabic and English text side by side with a preview; the ten-point
 * summary with an icon each; publishing asks everyone to accept again (or not, for a typo fix).
 */
export default function Legal() {
  const { docId } = useParams()
  return docId ? <Editor id={Number(docId)} /> : <Versions />
}

function Versions() {
  const toast = useToast()
  const nav = useNavigate()
  const [data, setData] = useState(null)
  useEffect(() => { legal.versions().then(setData).catch((e) => toast.error('Could not load', e.message)) }, [toast])
  if (!data) return null
  const live = data.versions.find((v) => v.doc.status === 'published')
  const draft = data.versions.find((v) => v.doc.status === 'draft')
  const start = async () => {
    try { const r = await legal.newDraft(); nav(`/superadmin/legal/${r.docId}`) } catch (e) { toast.error('Could not start a new version', e.message) }
  }
  return (
    <div className="space-y-4" data-testid="legal">
      <PageHeader title="Terms of use" description="The agreement clients accept at sign-in, with its 10-point summary. Shown in POSMAIN at sign-in, in the footer and before cancelling."
        actions={draft
          ? <Btn primary onClick={() => nav(`/superadmin/legal/${draft.doc.docId}`)} data-testid="legal-open-draft"><FileSignature className="w-4 h-4" />Continue draft {draft.doc.version}</Btn>
          : <Btn primary onClick={start} data-testid="legal-new"><FilePlus2 className="w-4 h-4" />New version</Btn>} />
      <div className="grid gap-3 grid-cols-2 md:grid-cols-4">
        <StatCard label="Version in use" value={live ? live.doc.version : '—'} sub={live ? `since ${when(live.doc.publishedAtUtc)}` : ''} />
        <StatCard label="Accepted by" value={live ? `${num(live.acceptedUsers)} users` : '—'} sub={live ? `${num(live.acceptedClients)} of ${num(data.activeClients)} active clients` : ''}
          tone={live && live.acceptedClients < data.activeClients ? 'warn' : 'ok'} />
        <StatCard label="Asks again" value={live?.doc.requireAccept ? 'Yes' : 'No'} sub="every user accepts this version once" />
        <StatCard label="Versions" value={num(data.versions.length)} />
      </div>
      <Panel title="Versions" subtitle="Open one to read it, see who accepted it, or (a draft) edit it.">
        <DataTable rows={data.versions.map((v) => ({ ...v.doc, acceptedUsers: v.acceptedUsers, acceptedClients: v.acceptedClients }))} empty="—"
          initialSort={{ key: 'docId', dir: 'desc' }} onRowClick={(r) => nav(`/superadmin/legal/${r.docId}`)}
          columns={[{ key: 'version', label: 'Version' }, { key: 'status', label: 'State', render: (r) => <Pill s={r.status} /> },
            { key: 'publishedAtUtc', label: 'Published', render: (r) => (r.publishedAtUtc ? `${when(r.publishedAtUtc)} · ${r.publishedBy}` : '—') },
            { key: 'changeNote', label: 'What changed', render: (r) => r.changeNote ?? '—' },
            { key: 'acceptedUsers', label: 'Accepted', align: 'right', render: (r) => `${num(r.acceptedUsers)} users · ${num(r.acceptedClients)} clients` }]} />
      </Panel>
    </div>
  )
}

function Editor({ id }) {
  const toast = useToast()
  const nav = useNavigate()
  const [doc, setDoc] = useState(null)
  const [side, setSide] = useState('en')
  const [preview, setPreview] = useState(false)
  const [busy, setBusy] = useState(false)
  const [askAgain, setAskAgain] = useState(true)
  const [who, setWho] = useState(null)
  const load = useCallback(() => legal.get(id).then((d) => { setDoc(d); setAskAgain(d.requireAccept ?? true) }).catch((e) => toast.error('Could not load', e.message)), [id, toast])
  useEffect(() => { load() }, [load])
  useEffect(() => { if (doc && doc.status !== 'draft') legal.acceptances(id).then(setWho).catch(() => setWho([])) }, [doc, id])
  if (!doc) return null
  const draft = doc.status === 'draft'
  const set = (k, v) => setDoc({ ...doc, [k]: v })
  const setPoint = (i, k, v) => set('summary', doc.summary.map((p, j) => (j === i ? { ...p, [k]: v } : p)))
  const move = (i, d) => { const s = [...doc.summary]; const [x] = s.splice(i, 1); s.splice(i + d, 0, x); set('summary', s) }
  const body = () => ({ version: doc.version, titleEn: doc.titleEn, titleAr: doc.titleAr, bodyEn: doc.bodyEn, bodyAr: doc.bodyAr, summary: doc.summary, changeNote: doc.changeNote, requireAccept: askAgain })
  const save = async () => {
    setBusy(true)
    try { await legal.save(id, body()); toast.success('Draft saved') } catch (e) { toast.error('Not saved', e.message) } finally { setBusy(false) }
  }
  const publish = async () => {
    if (!window.confirm(`Publish version ${doc.version}? ${askAgain ? 'Every user will be asked to accept it at their next sign-in.' : 'Users will not be asked again.'}`)) return
    setBusy(true)
    try { await legal.publish(id, body()); toast.success(`Version ${doc.version} is now in use`); nav('/superadmin/legal') } catch (e) { toast.error('Not published', e.message) } finally { setBusy(false) }
  }
  const remove = async () => {
    if (!window.confirm('Delete this draft?')) return
    try { await legal.remove(id); nav('/superadmin/legal') } catch (e) { toast.error('Not deleted', e.message) }
  }
  const ar = side === 'ar'
  return (
    <div className="space-y-4" data-testid="legal-editor">
      <PageHeader title={`Terms of use · version ${doc.version}`} description={draft ? 'A draft: clients see it only after you publish it.' : `${STATUS[doc.status]?.label}. Published ${when(doc.publishedAtUtc)} by ${doc.publishedBy}.`}
        actions={<div className="flex flex-wrap gap-2">
          <Btn onClick={() => nav('/superadmin/legal')}>All versions</Btn>
          {draft && <Btn danger onClick={remove}><Trash2 className="w-4 h-4" />Delete draft</Btn>}
          {draft && <Btn onClick={save} disabled={busy} data-testid="legal-save"><Save className="w-4 h-4" />Save draft</Btn>}
          {draft && <Btn primary onClick={publish} disabled={busy} data-testid="legal-publish"><Send className="w-4 h-4" />Publish</Btn>}
        </div>} />
      {draft && (
        <Panel title="Version">
          <div className="grid gap-3 md:grid-cols-4">
            <Field label="Version number"><input className={inp} style={st} value={doc.version} onChange={(e) => set('version', e.target.value)} data-testid="legal-version" /></Field>
            <Field label="Title (English)"><input className={inp} style={st} value={doc.titleEn} onChange={(e) => set('titleEn', e.target.value)} /></Field>
            <Field label="Title (Arabic)"><input dir="rtl" className={inp} style={st} value={doc.titleAr} onChange={(e) => set('titleAr', e.target.value)} /></Field>
            <Field label="What changed (shown to users)" hint="One line, e.g. 'New cancellation rules for yearly plans'."><input className={inp} style={st} value={doc.changeNote ?? ''} onChange={(e) => set('changeNote', e.target.value)} data-testid="legal-note" /></Field>
          </div>
          <label className="mt-3 flex items-center gap-2 text-[length:calc(13px*var(--fz))]" style={{ color: 'var(--text)' }}>
            <input type="checkbox" checked={askAgain} onChange={(e) => setAskAgain(e.target.checked)} data-testid="legal-ask" />
            Everyone accepts this version again at their next sign-in (untick only for a typo fix)
          </label>
        </Panel>
      )}

      <Panel title="Summary in 10 points" subtitle="What users read first (the Summarise button). One short title and one sentence each, in both languages.">
        <div className="space-y-2" data-testid="legal-points">
          {doc.summary.map((p, i) => {
            const Icon = ICONS[p.icon] ?? FileSignature
            return (
              <div key={i} className="rounded-xl border p-2.5 grid gap-2 md:grid-cols-[auto_minmax(0,1fr)_minmax(0,1fr)_auto]" style={{ borderColor: 'var(--border)' }}>
                <div className="flex md:flex-col items-center gap-1">
                  <span className="grid h-9 w-9 place-items-center rounded-full" style={{ background: 'var(--bg3)' }}><Icon className="w-4 h-4" /></span>
                  {draft && <select className="h-8 rounded-lg border bg-transparent px-1 text-[length:calc(11.5px*var(--fz))]" style={st} value={p.icon} onChange={(e) => setPoint(i, 'icon', e.target.value)} aria-label="Icon">
                    {Object.keys(ICONS).map((k) => <option key={k} value={k}>{k}</option>)}
                  </select>}
                </div>
                <div className="space-y-1.5">
                  {draft ? <>
                    <input className={inp} style={st} value={p.titleEn} onChange={(e) => setPoint(i, 'titleEn', e.target.value)} placeholder="Title" />
                    <textarea className="w-full rounded-lg border bg-transparent p-2 min-h-14" style={st} value={p.en} maxLength={300} onChange={(e) => setPoint(i, 'en', e.target.value)} />
                  </> : <><b>{p.titleEn}</b><p className={small} style={{ color: 'var(--text2)' }}>{p.en}</p></>}
                </div>
                <div className="space-y-1.5" dir="rtl">
                  {draft ? <>
                    <input className={inp} style={st} value={p.titleAr} onChange={(e) => setPoint(i, 'titleAr', e.target.value)} placeholder="العنوان" />
                    <textarea className="w-full rounded-lg border bg-transparent p-2 min-h-14" style={st} value={p.ar} maxLength={300} onChange={(e) => setPoint(i, 'ar', e.target.value)} />
                  </> : <><b>{p.titleAr}</b><p className={small} style={{ color: 'var(--text2)' }}>{p.ar}</p></>}
                </div>
                {draft && <div className="flex md:flex-col gap-1">
                  <button className="p-1.5 rounded border" style={st} disabled={i === 0} onClick={() => move(i, -1)} aria-label="Up"><ArrowUp className="w-3.5 h-3.5" /></button>
                  <button className="p-1.5 rounded border" style={st} disabled={i === doc.summary.length - 1} onClick={() => move(i, 1)} aria-label="Down"><ArrowDown className="w-3.5 h-3.5" /></button>
                  <button className="p-1.5 rounded border" style={{ ...st, color: 'var(--danger)' }} onClick={() => set('summary', doc.summary.filter((_, j) => j !== i))} aria-label="Remove"><Trash2 className="w-3.5 h-3.5" /></button>
                </div>}
              </div>
            )
          })}
          {draft && doc.summary.length < 12 && <Btn onClick={() => set('summary', [...doc.summary, { icon: 'contract', titleEn: '', titleAr: '', en: '', ar: '' }])}><Plus className="w-4 h-4" />Add a point</Btn>}
          {doc.summary.length !== 10 && <Note tone="warn" title={`${doc.summary.length} points`}>10 points read best.</Note>}
        </div>
      </Panel>

      <Panel title="Full text" subtitle="## starts an article heading, 1. a clause, a blank line separates paragraphs, **bold**. Paste from Word as plain text.">
        <div className="flex flex-wrap items-center gap-2 mb-2">
          {[['en', 'English'], ['ar', 'العربية']].map(([k, l]) => (
            <button key={k} onClick={() => setSide(k)} className="h-8 px-3 rounded-full border text-[length:calc(12.5px*var(--fz))]" data-side={k}
              style={side === k ? { background: 'var(--primary)', color: 'var(--primary-fg)', borderColor: 'transparent' } : st}>{l}</button>
          ))}
          <span className="flex-1" />
          {draft && <Btn onClick={() => setPreview(!preview)}><Eye className="w-4 h-4" />{preview ? 'Edit' : 'Preview'}</Btn>}
        </div>
        {draft && !preview
          ? <textarea dir={ar ? 'rtl' : 'ltr'} className="w-full rounded-lg border bg-transparent p-3 font-mono text-[length:calc(12.5px*var(--fz))] leading-6" style={{ ...st, minHeight: '28rem' }}
              value={ar ? doc.bodyAr : doc.bodyEn} onChange={(e) => set(ar ? 'bodyAr' : 'bodyEn', e.target.value)} data-testid="legal-body" />
          : <div className="max-h-[36rem] overflow-y-auto pr-1"><Preview text={ar ? doc.bodyAr : doc.bodyEn} dir={ar ? 'rtl' : 'ltr'} /></div>}
      </Panel>

      {!draft && who && (
        <Panel title="Who accepted this version" subtitle="Each user once: when, from which address and device.">
          <DataTable rows={who} empty="Nobody yet." searchKeys={['client', 'username']} initialSort={{ key: 'acceptedAtUtc', dir: 'desc' }}
            columns={[{ key: 'acceptedAtUtc', label: 'When', render: (r) => when(r.acceptedAtUtc) }, { key: 'client', label: 'Client' }, { key: 'username', label: 'User' },
              { key: 'ip', label: 'Address', dim: true }, { key: 'device', label: 'Device', render: (r) => <span className="line-clamp-1" title={r.device}>{r.device}</span> }]} />
        </Panel>
      )}
    </div>
  )
}
