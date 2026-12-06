import { buildUsageChart, normalizeUsageReport, forecastUsage, flowLabel, usageCalendarRanges, usageCalendarStart, usageChartCsv, usageChartWindow, usageInterfaces, usageRangeLabel, usageScales, usageZoom, usageTooltipPosition, defaultUsageRetention, type UsageCalendarRange, type UsageChartOptions, type UsageLoadProgress, type UsagePoint, type UsageReport, type UsageScope } from './device-usage-model';

export interface UsageSelect {
    element: HTMLElement;
    value: string;
    setOptions: (options: {value: string; text: string}[]) => void;
}
export interface UsageChartEnvironment {
    title?: string;
    localLabel?: string;
    select?: (label: string, options: {value: string; text: string}[], change: (value: string) => void) => UsageSelect;
    resize?: (element: HTMLElement, change: () => void) => void;
    configure: (enabled: boolean, scope: UsageScope) => Promise<void>;
    confirm?: (enabled: boolean) => Promise<boolean>;
    windowChanged?: () => void;
    exportCsv?: (csv: string) => Promise<void>;
}
const usageColors = ['#1584e8', '#ef7c25', '#0b9d8a', '#a16add', '#db5376', '#7a9430', '#18a5bf', '#a07554'];
const usagePlotLeft = 68, usagePlotRight = 18;

function usageRangeChoices(scale: typeof usageScales[number]) {
    return [
        ...usageCalendarRanges,
        ...scale.ranges.map(seconds => ({value: String(seconds), text: usageRangeLabel(seconds)})),
        {value: 'custom', text: '自选时间'},
    ];
}

function usageElement<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = '') {
    const node = document.createElement(tag); node.className = className; node.textContent = text; return node;
}
function usageNativeSelect(label: string, options: {value: string; text: string}[], change: (value: string) => void): UsageSelect {
    const element = usageElement('select'); element.setAttribute('aria-label', label);
    const control = { element, get value() { return element.value; }, set value(value: string) {element.value = value;}, setOptions(choices: {value: string; text: string}[]) {
        const value = element.value;
        element.replaceChildren(...choices.map(choice => {const option = usageElement('option', '', choice.text); option.value = choice.value; return option;}));
        element.value = choices.some(choice => choice.value === value) ? value : choices[0]?.value || '';
    }};
    control.setOptions(options); element.onchange = () => change(element.value); return control;
}

function sameUsagePoint(a: UsagePoint, b: UsagePoint) {
    return a === b || (a.at === b.at && a.resolution === b.resolution && a.account === b.account && a.device === b.device
        && a.interfaceId === b.interfaceId && a.interfaceName === b.interfaceName && a.local === b.local
        && a.usedMb === b.usedMb && a.sampledSeconds === b.sampledSeconds
        && a.startedAt === b.startedAt && a.endedAt === b.endedAt);
}

/** Shared DOM renderer: the App supplies its existing menus/motion; LuCI supplies its own controls. */
export class UsageChart {
    private data: UsageReport = {enabled: false, scope: 'local', accounts: [], history: [], series: []};
    private options: UsageChartOptions = {scale: 'minute', range: 21600, mode: 'monthly', presentation: 'sum', interfaces: null, account: ''};
    private title = usageElement('h3', '', '流量趋势');
    private status = usageElement('p', 'traffic-note');
    private loading = usageElement('div', 'traffic-loading');
    private loadingText = usageElement('p', 'traffic-note');
    private loadingFill = usageElement('div', 'traffic-loading-fill');
    private enabled = usageElement('button', 'btn btn-secondary btn-sm', '开启统计');
    private content = usageElement('div', 'traffic-content');
    private scopeLocal = usageElement('button', 'btn btn-secondary btn-sm', '仅本机设备');
    private scopeAll = usageElement('button', 'btn btn-secondary btn-sm', '全部在线设备');
    private interfaceChoices = usageElement('div', 'traffic-interfaces');
    private legend = usageElement('div', 'traffic-legend');
    private plot = usageElement('div', 'traffic-plot');
    private tooltip = usageElement('div', 'traffic-tooltip');
    private summary = usageElement('p', 'traffic-note');
    private devices = usageElement('div', 'traffic-device-list');
    private range: UsageSelect;
    private account: UsageSelect;
    private canvas: SVGSVGElement | null = null;
    private cursor: SVGLineElement | null = null;
    private chart = buildUsageChart([], this.options);
    private width = 1000;
    private hover = -1;
    private busy = false;
    private viewScope: UsageScope = 'local';
    private dates = usageElement('div','traffic-dates');
    private startInput = usageElement('input');
    private endInput = usageElement('input');
    private calendarRange?: UsageCalendarRange;
    private zoom: [number, number] | null = null;
    private wheelFrame = 0;
    private accountStamp = '';
    private interfacesStamp = '';
    private stamp = '';
    private observer?: ResizeObserver;
    constructor(private root: HTMLElement, private environment: UsageChartEnvironment) {
        root.classList.add('traffic-chart');
        this.title.textContent = environment.title || '流量趋势';
        this.scopeLocal.textContent = environment.localLabel || '仅本机设备';
        const header = usageElement('div', 'traffic-heading'), intro = usageElement('div'); intro.append(this.title, this.status);
        const loadingBody = usageElement('div', 'traffic-loading-body'), track = usageElement('div', 'traffic-loading-track');
        track.append(this.loadingFill);
        loadingBody.append(this.loadingText, track);
        this.loading.append(loadingBody);
        this.loading.setAttribute('role', 'progressbar');
        this.loading.setAttribute('aria-label', '正在加载流量历史');
        this.loading.setAttribute('aria-valuemin', '0');
        this.loading.setAttribute('aria-hidden', 'true');
        this.enabled.type = 'button'; this.enabled.onclick = () => {void this.configure(!this.data.enabled, this.data.scope);};
        header.append(intro, this.enabled);
        const scope = usageElement('div', 'traffic-scope'); scope.append(usageElement('span', '', '查看范围'), this.scopeLocal, this.scopeAll);
        this.scopeLocal.type = this.scopeAll.type = 'button';
        this.scopeLocal.onclick = () => {this.viewScope='local';this.draw();this.drawDevices();};
        this.scopeAll.onclick = () => {this.viewScope='all';this.draw();this.drawDevices();};
        const controls = usageElement('div', 'traffic-controls');
        const select = (label: string, choices: {value: string; text: string}[], change: (value: string) => void) => {
            const field = usageElement('div', 'traffic-field'), caption = usageElement('span', '', label);
            const control = (environment.select || usageNativeSelect)(label, choices, change);
            field.append(caption, control.element); controls.append(field); return control;
        };
        select('统计尺度', usageScales.map(item => ({value: item.value, text: item.text})), value => {
            this.options.scale = value as UsageChartOptions['scale'];
            const scale = usageScales.find(item => item.value === value)!;
            if (!(scale.ranges as readonly number[]).includes(this.options.range)) {
                this.options.range = scale.ranges[scale.ranges.length > 1 ? 1 : 0];
            }
            this.range.setOptions(usageRangeChoices(scale));
            this.range.value = this.options.start !== undefined ? 'custom' : this.calendarRange ?? String(this.options.range);
            this.clearZoom();
            this.draw();
        });
        this.range = select('时间范围', usageRangeChoices(usageScales[0]), value => {
            if (value === 'custom') {
                const {start, end} = this.selectedWindow();
                this.setCustomWindow(start, end);
            } else {
                this.calendarRange = usageCalendarRanges.find(range => range.value === value)?.value;
                if (!this.calendarRange) this.options.range = Number(value);
                delete this.options.start;
                delete this.options.end;
            }
            this.clearZoom();
            this.draw();
        });
        this.range.value = String(this.options.range);
        select('流量显示', [{value: 'monthly', text: '当月累计'}, {value: 'delta', text: '每段新增流量'}, {value: 'cumulative', text: '所选范围累计'}], value => {this.options.mode = value as UsageChartOptions['mode']; this.draw();});
        select('曲线', [{value: 'sum', text: '所有接口合计'}, {value: 'interfaces', text: '按接口同时显示'}], value => {
            this.options.presentation = value as UsageChartOptions['presentation'];
            this.draw();
        });
        this.account = select('账号', [{value: '', text: '全部账号'}], value => {this.options.account = value; this.options.interfaces = null; this.draw();});
        const exportButton = usageElement('button', 'btn btn-secondary btn-sm', '导出 CSV'); exportButton.type = 'button';
        exportButton.onclick = () => {void this.export().catch(() => {this.status.textContent = '导出失败，请重试。';});};
        controls.append(exportButton); this.interfaceChoices.hidden = true;
        for(const [input,label] of [[this.startInput,'开始时间'],[this.endInput,'结束时间']] as const){
            input.type='datetime-local';input.step='60';input.setAttribute('aria-label',label);const field=usageElement('label');field.append(document.createTextNode(label+'（北京时间）'),input);this.dates.append(field);
            input.onchange=()=>{const start=Date.parse(this.startInput.value+':00+08:00')/1000,end=Date.parse(this.endInput.value+':00+08:00')/1000+59;
                if(Number.isFinite(start)&&Number.isFinite(end)&&end>start){this.setCustomWindow(start,end);this.clearZoom();this.draw();}else this.status.textContent='请选择有效的起止时间。';};
        }
        this.dates.hidden=true;
        this.plot.tabIndex = 0; this.plot.setAttribute('role', 'group'); this.plot.setAttribute('aria-label', '流量趋势，使用左右方向键查看采样值');
        this.plot.onpointermove = event => {
            const bounds = this.plot.getBoundingClientRect(), [first, last] = this.visibleIndices();
            const index = Math.round(first + (last - first) * this.plotRatio(event.clientX, bounds));
            this.showPoint(index, {x: event.clientX - bounds.left, y: event.clientY - bounds.top});
        };
        this.plot.onpointerleave = () => {
            if (this.clearZoom()) this.paint();
            else if (document.activeElement !== this.plot) this.hidePoint();
        };
        this.plot.onblur = () => this.hidePoint();
        this.plot.addEventListener('wheel', event => {
            const last = this.chart.times.length - 1;
            const hasHistory = this.data.accounts.length > 0 || this.data.history.length > 0
                || this.data.series.length > 0 || (this.data.switches?.length ?? 0) > 0;
            if ((!this.data.enabled && !hasHistory) || last < 2 || event.deltaY === 0) return;
            event.preventDefault();
            const bounds = this.plot.getBoundingClientRect();
            const ratio = this.plotRatio(event.clientX, bounds);
            const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? bounds.height : 1);
            const factor = Math.exp(Math.max(-1, Math.min(1, delta * .002)));
            const [start, end] = this.zoom ?? [0, last];
            const next = usageZoom(start, end, ratio, factor, last);
            if (next[0] === start && next[1] === end) return;
            this.zoom = next[0] === 0 && next[1] === last ? null : next;
            if (!this.wheelFrame) this.wheelFrame = requestAnimationFrame(() => {this.wheelFrame = 0; this.paint();});
        },{passive:false});
        this.plot.onkeydown = event => {
            if (!['ArrowLeft', 'ArrowRight', 'Home', 'End', 'Escape'].includes(event.key)) return;
            event.preventDefault();
            if (event.key === 'Escape') {this.hidePoint(); return;}
            const [first, last] = this.visibleIndices();
            const initial = this.chart.curves.reduce((earliest, curve) => {
                const index = curve.points.findIndex((point, index) => index >= first && index <= last && point !== null);
                return index < 0 ? earliest : Math.min(earliest, index);
            }, last);
            this.showPoint(event.key === 'Home' ? first : event.key === 'End' ? last : this.hover < 0 ? initial : this.hover + (event.key === 'ArrowLeft' ? -1 : 1));
        };
        const details = usageElement('details', 'traffic-devices'); details.append(usageElement('summary', '', '当前在线设备'), this.devices);
        const note = usageElement('p', 'traffic-note', '下载计费量 · 滚轮临时缩放，移出图表恢复 · 虚线连接采样中断 · 当月累计仅含已采集记录');
        this.content.append(scope, controls, this.dates, this.interfaceChoices, this.legend, this.plot, this.summary, note, details);
        this.content.hidden = true; root.replaceChildren(header, this.loading, this.content);
        if (typeof ResizeObserver !== 'undefined') {
            this.observer = new ResizeObserver(() => {
                const width = Math.max(300, Math.round(this.plot.clientWidth));
                if (width !== this.width && !this.content.hidden) {this.width = width; this.paint();}
            });
            this.observer.observe(this.plot);
        }
        this.update(this.data);
    }
    private resize(element: HTMLElement, change: () => void) {if (this.environment.resize) this.environment.resize(element, change); else change();}
    private async configure(enabled: boolean, scope: UsageScope) {
        if (this.busy || (enabled === this.data.enabled && scope === this.data.scope)) return;
        this.busy = true;
        const confirmed=await (this.environment.confirm?this.environment.confirm(enabled):Promise.resolve(window.confirm(enabled?'开启流量统计？':'暂停流量统计？已有历史会保留。')));
        if(!confirmed){this.busy=false;return;}
        this.enabled.disabled = true;
        try {await this.environment.configure(enabled, scope);} catch {this.status.textContent = '设置未保存，请重试。';}
        finally {this.busy = false; this.enabled.disabled = false;}
    }
    private setCustomWindow(start:number,end:number){
        this.calendarRange = undefined;
        const shift=Math.max(0,end-Date.now()/1000);this.options.start=Math.max(0,start-shift);this.options.end=end-shift;this.options.range=this.options.end-this.options.start;
        this.range.value='custom';
        const format=(at:number)=>new Date((at+28800)*1000).toISOString().slice(0,16);
        this.startInput.value=format(this.options.start);this.endInput.value=format(this.options.end);
    }
    private selectedWindow(now = Date.now() / 1000) {
        const start = this.options.start ?? (this.calendarRange ? usageCalendarStart(this.calendarRange, now) : now - this.options.range);
        return {start, end: Math.min(now, this.options.end ?? now)};
    }
    private clearZoom() {
        const active = this.zoom !== null || this.wheelFrame !== 0;
        this.zoom = null;
        if (this.wheelFrame) cancelAnimationFrame(this.wheelFrame);
        this.wheelFrame = 0;
        return active;
    }
    private visibleIndices(): [number, number] {
        const max = Math.max(0, this.chart.times.length - 1);
        const [first, last] = this.zoom ?? [0, max];
        return [Math.min(max, Math.floor(first)), Math.min(max, Math.ceil(last))];
    }
    private plotRatio(clientX: number, bounds: DOMRect) {
        const x = (clientX - bounds.left) / Math.max(1, bounds.width) * this.width;
        return Math.max(0, Math.min(1, (x - usagePlotLeft) / (this.width - usagePlotLeft - usagePlotRight)));
    }
    private viewed(){return normalizeUsageReport({...this.data,scope:this.viewScope});}
    update(data: UsageReport, message = '') {
        const scoped = normalizeUsageReport(data);
        const next = {...scoped, enabled: data.enabled === true, scope: data.scope === 'all' ? 'all' as const : 'local' as const, accounts: scoped.accounts, history: scoped.history, series: scoped.series};
        const hasHistory = data.accounts.length > 0 || data.history.length > 0
            || data.series.length > 0 || (data.switches?.length ?? 0) > 0;
        const canView = next.enabled || hasHistory;
        this.status.textContent = message || (next.enabled
            ? `计费下载量 · 每分钟更新 · 采集${next.scope === 'local' ? this.scopeLocal.textContent : '全部在线设备'}`
            : hasHistory
                ? `统计已暂停 · 正在查看已有历史数据（原采集${next.scope === 'local' ? this.scopeLocal.textContent : '全部在线设备'}）`
                : '流量统计未开启，可手动开启。');
        const calendarStart = this.calendarRange ? this.selectedWindow().start : null;
        const stamp = JSON.stringify([next.enabled, next.scope, next.accounts, next.history, next.switches, message, calendarStart]);
        if (stamp === this.stamp && next.series.length === this.data.series.length &&
            next.series.every((row, index) => sameUsagePoint(row, this.data.series[index]))) return;
        this.stamp = stamp; this.data = next;
        this.enabled.textContent = next.enabled ? '暂停统计' : '开启统计'; this.enabled.setAttribute('aria-pressed', String(next.enabled));
        this.resize(this.root, () => {
        this.content.hidden = !canView;
        for (const [button, scope] of [[this.scopeLocal, 'local'], [this.scopeAll, 'all']] as const) {
            button.setAttribute('aria-pressed', String(this.viewScope === scope));
        }
        if (!canView) {this.clearZoom(); return;}
        const accounts = [...new Set([...next.accounts.map(item => item.account), ...next.series.map(item => item.account)])].sort();
        const accountStamp = JSON.stringify(accounts);
        if (accountStamp !== this.accountStamp) {
            this.accountStamp = accountStamp;
            this.account.setOptions([{value: '', text: '全部账号'}, ...accounts.map(value => ({value, text: value}))]);
            this.options.account = this.account.value;
        }
        this.draw(false); this.drawDevices();
        });
    }
    showLoading(progress: UsageLoadProgress | null) {
        this.loading.classList.toggle('is-loading', progress !== null);
        this.loading.setAttribute('aria-hidden', String(progress === null));
        this.plot.setAttribute('aria-busy', String(progress !== null));
        if (!progress) return;
        this.loadingText.textContent = `正在加载流量历史 · ${progress.completed} / ${progress.total} 段`;
        this.loading.setAttribute('aria-valuemax', String(progress.total));
        this.loading.setAttribute('aria-valuenow', String(progress.completed));
        this.loadingFill.style.transform = `scaleX(${progress.completed / progress.total})`;
    }
    showError(message: string) {this.status.textContent = message;}
    query() {
        const {start, end} = this.selectedWindow();
        const {sampleStart, resolution} = usageChartWindow(this.options.scale, start, end);
        return {start: sampleStart, end: Math.ceil(end), resolution, monthly: this.options.mode === 'monthly'};
    }
    destroy() {this.observer?.disconnect();this.clearZoom();}
    private updateInterfaces(series: UsagePoint[]) {
        const choices = usageInterfaces(series, this.options.account), stamp = JSON.stringify([choices, this.options.interfaces]);
        if (stamp === this.interfacesStamp) return; this.interfacesStamp = stamp;
        this.interfaceChoices.replaceChildren();
        for (const choice of choices) {
            const label = usageElement('label'), checkbox = usageElement('input'); checkbox.type = 'checkbox'; checkbox.value = choice.id;
            checkbox.checked = this.options.interfaces === null || this.options.interfaces.includes(choice.id);
            checkbox.onchange = () => {
                this.options.interfaces = [...this.interfaceChoices.querySelectorAll<HTMLInputElement>('input:checked')].map(input => input.value);
                this.draw();
            };
            label.append(checkbox, document.createTextNode(choice.name)); this.interfaceChoices.append(label);
        }
        if (!choices.length) this.interfaceChoices.textContent = '采样后可选择接口';
    }
    private draw(animate = true) {
        if (animate) {this.resize(this.root, () => this.draw(false));this.environment.windowChanged?.();return;}
        this.dates.hidden=this.options.start===undefined;
        this.interfaceChoices.hidden = this.options.presentation !== 'interfaces';
        this.scopeLocal.setAttribute('aria-pressed',String(this.viewScope==='local'));this.scopeAll.setAttribute('aria-pressed',String(this.viewScope==='all'));
        const series = this.viewed().series;
        this.updateInterfaces(series);
        const now = Date.now() / 1000;
        this.chart = buildUsageChart(series, {...this.options, ...this.selectedWindow(now), now});
        this.width = Math.max(300, this.plot.clientWidth || 1000);
        this.legend.replaceChildren(...this.chart.curves.map((curve, index) => {
            const item = usageElement('span'), dot = usageElement('i'); dot.style.background = usageColors[index % usageColors.length];
            item.append(dot, document.createTextNode(curve.name)); return item;
        }));
        this.summary.textContent = this.chart.samples ? `所选范围新增 ${flowLabel(this.chart.totalMb)} · ${this.chart.curves.length} 条曲线` : '所选范围暂无记录，连续两次采样后开始绘图。';
        this.paint();
    }
    private paint() {
        const [first, last] = this.visibleIndices();
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), width = this.width, height = 270, left = usagePlotLeft, right = width - usagePlotRight, bottom = height - 30, top = 20;
        svg.setAttribute('viewBox', `0 0 ${width} ${height}`); svg.setAttribute('aria-hidden', 'true');
        const node = (tag: string, attrs: Record<string, string>, text = '') => {
            const item = document.createElementNS(svg.namespaceURI, tag); for (const [key, value] of Object.entries(attrs)) item.setAttribute(key, value); item.textContent = text; svg.append(item); return item;
        };
        const maximum = this.chart.curves.reduce((max,curve)=>curve.points.slice(first, last + 1).reduce<number>((value,point)=>Math.max(value,point??0),max),.01);
        const power = 10 ** Math.floor(Math.log10(maximum)), max = Math.ceil(maximum / power / 0.5) * power * 0.5;
        const x = (index: number) => left + (index - first) / Math.max(1, last - first) * (right - left), y = (value: number) => bottom - value / max * (bottom - top);
        for (let i = 0; i <= 4; i++) {
            const value = max * i / 4, position = y(value);
            node('line', {x1: String(left), x2: String(right), y1: String(position), y2: String(position), class: 'traffic-grid'});
            node('text', {x: String(left - 10), y: String(position + 4), 'text-anchor': 'end', class: 'traffic-axis'}, flowLabel(value));
        }
        const labelCount = Math.min(width < 500 ? 2 : 4, last - first + 1);
        for (let i = 0; i < labelCount; i++) {
            const index = first + Math.round(i * (last - first) / Math.max(1, labelCount - 1));
            node('text', {x: String(x(index)), y: String(height - 7), 'text-anchor': i === 0 ? 'start' : i === labelCount - 1 ? 'end' : 'middle', class: 'traffic-axis'}, this.timeLabel(this.chart.times[index]));
        }
        let hasSamples = false;
        this.chart.curves.forEach((curve, index) => {
            let path = '', gaps = '', previous = -1;
            for (let i = first; i <= last; i++) {
                const point = curve.points[i];
                if (point === null) continue;
                hasSamples = true;
                const connected=previous>=0&&(curve.joinPrevious?curve.joinPrevious[i]:previous===i-1);
                if(previous>=0&&!connected)gaps+=`M${x(previous).toFixed(2)},${y(curve.points[previous]!).toFixed(2)} L${x(i).toFixed(2)},${y(point).toFixed(2)} `;
                path += `${connected ? 'L' : 'M'}${x(i).toFixed(2)},${y(point).toFixed(2)} `; previous=i;
                if (curve.points[i - 1] == null && curve.points[i + 1] == null) node('circle', {cx: String(x(i)), cy: String(y(point)), r: '2.5', fill: usageColors[index % usageColors.length]});
            }
            if(gaps)node('path',{d:gaps,fill:'none',stroke:usageColors[index%usageColors.length],'stroke-width':'1.3',class:'traffic-gap'});
            node('path', {d: path, fill: 'none', stroke: usageColors[index % usageColors.length], 'stroke-width': '1.8', 'stroke-linejoin': 'round', class: 'traffic-line'});
        });
        const from = this.chart.times[first], to = this.chart.times[last];
        for(const change of this.visibleSwitches(from, to)){
            const position=left+(change.at-from)/Math.max(1,to-from)*(right-left);
            const marker=node('line',{x1:String(position),x2:String(position),y1:String(top),y2:String(bottom),class:'traffic-switch'});
            const title=document.createElementNS(svg.namespaceURI,'title');title.textContent=`${change.interfaceName} ${change.from||'未登录'} → ${change.to||'未登录'} · ${change.reason||'原因未记录'}`;marker.append(title);
        }
        this.cursor = node('line', {x1: '0', x2: '0', y1: String(top), y2: String(bottom), class: 'traffic-cursor', visibility: 'hidden'}) as SVGLineElement;
        this.canvas = svg; this.plot.replaceChildren(svg, this.tooltip); this.tooltip.hidden = true; this.hover = -1;
        if (!hasSamples) {
            const empty = usageElement('span', 'traffic-empty', this.zoom ? '当前视图暂无采样' : '等待连续采样'); if (this.options.presentation === 'interfaces' && this.options.interfaces?.length === 0) empty.textContent = '请选择至少一个接口';
            this.plot.append(empty);
        }
    }
    private visibleSwitches(first: number, last: number) {
        return (this.data.switches||[]).filter(item=>item.at>=first&&item.at<=last&&(!this.options.account||item.from===this.options.account||item.to===this.options.account)&&(this.options.interfaces===null||this.options.interfaces.includes(item.interfaceId))).slice(-30);
    }
    private timeLabel(at: number, full = false) {
        const date = new Date((at + 28800) * 1000).toISOString();
        const [first, last] = this.visibleIndices();
        const span = this.chart.times[last] - this.chart.times[first];
        return full ? date.slice(0, 19).replace('T', ' ') : this.chart.scale === 'month' ? date.slice(0, 7) : this.chart.scale === 'day' || span > 86400 ? date.slice(5, 10) + (this.chart.scale === 'hour' ? ' ' + date.slice(11, 16) : '') : date.slice(11, 16);
    }
    private showPoint(index: number,pointer?:{x:number;y:number}) {
        if (!this.chart.times.length || !this.canvas || !this.cursor) return;
        const [first, last] = this.visibleIndices();
        this.hover = Math.max(first, Math.min(last, index));
        const plotWidth = this.width - usagePlotLeft - usagePlotRight;
        const x = usagePlotLeft + (this.hover - first) / Math.max(1, last - first) * plotWidth;
        this.cursor.setAttribute('x1', String(x)); this.cursor.setAttribute('x2', String(x)); this.cursor.setAttribute('visibility', 'visible');
        this.tooltip.replaceChildren(usageElement('strong', '', this.timeLabel(this.chart.times[this.hover], true)));
        this.chart.curves.forEach((curve, i) => {
            const item = usageElement('div'), label = usageElement('span', '', curve.name), value = curve.points[this.hover];
            label.style.color = usageColors[i % usageColors.length]; item.append(label, document.createTextNode(value === null ? ' 无采样' : ' ' + flowLabel(value))); this.tooltip.append(item);
        });
        const location = pointer || {x, y: this.plot.clientHeight / 2}, from = this.chart.times[first], to = this.chart.times[last];
        for(const change of this.visibleSwitches(from, to).filter(item=>Math.abs(usagePlotLeft+(item.at-from)/Math.max(1,to-from)*plotWidth-location.x)<=14)){
            const event=usageElement('section','traffic-change');
            event.append(usageElement('strong','',change.interfaceName),usageElement('div','',`${change.from||'未登录'} → ${change.to||'未登录'}`),usageElement('small','',`${this.timeLabel(change.at,true)} · ${change.reason||'原因未记录'}`));this.tooltip.append(event);
        }
        this.tooltip.hidden = false;
        const position=usageTooltipPosition(this.plot.clientWidth,this.plot.clientHeight,this.tooltip.offsetWidth,this.tooltip.offsetHeight,location.x,location.y);
        this.tooltip.style.left=`${position.left}px`;this.tooltip.style.top=`${position.top}px`;
    }
    private hidePoint() {this.hover = -1; this.tooltip.hidden = true; this.cursor?.setAttribute('visibility', 'hidden');}
    private drawDevices() {
        this.resize(this.devices, () => {
            this.devices.replaceChildren();
            for (const account of this.viewed().accounts) {
                const section = usageElement('section'), title = usageElement('h4', '', account.account); section.append(title);
                section.append(usageElement('p', 'traffic-note', account.error || (account.updatedAt ? `更新于 ${new Date(account.updatedAt * 1000).toLocaleTimeString('zh-CN', {hour12: false, timeZone: 'Asia/Shanghai'})}` : '等待查询')));
                for (const device of account.devices) {
                    const row = usageElement('div', 'traffic-device'), identity = usageElement('span', '', device.interfaceName || device.mac || device.ip), value = Number(device.usedFlowMb);
                    identity.append(usageElement('small', '', [device.ip || device.ipv6, device.local ? '本机设备' : '其他设备'].filter(Boolean).join(' · ')));
                    row.append(identity, usageElement('strong', '', device.usedFlowMb !== '' && Number.isFinite(value) ? flowLabel(value) : '--')); section.append(row);
                }
                if (!account.devices.length) section.append(usageElement('p', 'traffic-note', '暂无符合范围的在线设备'));
                const prediction = forecastUsage(this.data.history.filter(row => row.account === account.account), account.remainingFlow || '');
                if (prediction) section.append(usageElement('p', 'traffic-note', `按近 7 天采样估算，月底前约需 ${flowLabel(prediction.projectedMb)}${prediction.shortfallMb > 0 ? `，可能超出余量 ${flowLabel(prediction.shortfallMb)}` : '，当前余量预计足够'}`));
                this.devices.append(section);
            }
            const retention=this.data.retention||defaultUsageRetention;
            this.devices.append(usageElement('p', 'traffic-note', `分钟明细 ${retention.minuteHours} 小时 · 小时汇总 ${retention.hourDays} 天 · 每日汇总 ${retention.dayDays} 天，可在设置中调整。`));
            if(this.viewScope==='all'&&this.data.scope==='local')this.devices.append(usageElement('p','traffic-note','当前仅采集本机设备，可在设置中更改统计范围。'));
            this.devices.append(usageElement('p', 'traffic-note', '以上为本次在线会话已用流量。路由器上游的用量包含经该出口转发的流量。'));
        });
    }
    private async export() {
        const csv = usageChartCsv(this.chart, this.options.mode);
        if (this.environment.exportCsv) {await this.environment.exportCsv(csv); return;}
        const link = usageElement('a'); link.download = 'device-usage.csv'; link.href = URL.createObjectURL(new Blob([csv], {type: 'text/csv;charset=utf-8'}));
        link.click(); setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    }
}
