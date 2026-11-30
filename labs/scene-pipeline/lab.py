#!/usr/bin/env python3
"""Standalone scene lab. Python 3.10+, no third-party dependencies."""
import argparse
import base64
import json
import os
import re
import threading
import time
import urllib.request
import urllib.error
import uuid
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent
RUNS = ROOT / "runs"
LOCK = threading.RLock()
RUN = None
IMAGES = {}
ACTIVE = False

SKILLS = {
    "architect": """You are a narrative architect for short films. Interpret the author's brief even if written in French. Write in English, preserving requested dialogue language. Develop character desires, obstacles, cause-and-effect beats, escalation and resolution appropriate to the target duration. Respect fixed author choices and use freedom only where delegated. Avoid filler. Do not write screenplay, shot list or model prompts.""",
    "screenwriter": """You are a short-film screenwriter. Turn the author's brief and narrative architecture into a filmable screenplay with scene headings, visible actions, character behavior and natural dialogue. Show emotion through action. Preserve narrative progression and resolution. Fit the target duration. Write action in English and dialogue in the requested language. Do not write camera directions or generation prompts.""",
    "director": """You are a cinematic director. Preserve the screenplay and author's intent. Establish consistent visual identities (age, physique, facial features, hair, outfit, environment, spatial layout, style, light, palette). Design readable staging, choreography, framing, camera movement, editing, physical sounds, dialogue and music. Divide the scene into consecutive production clips of at most 10 seconds, with one to six cinematic shots per clip; use fewer shots where appropriate. Clip durations must sum to the requested target. For every clip specify opening and closing states, shot-local start times, durations, actions, camera, sound and continuity. Fit all actions and dialogue into the allotted time. Do not rewrite the story or write model prompts.
Return ONLY a JSON object of this form: {"visual_identity":"complete English visual specification","clips":[{"id":"C01","duration":10,"plan":"complete English directing plan for this clip"}]}. Use unique IDs C01, C02, etc., numeric durations from 4 to 10 seconds, and no Markdown fences.""",
    "storyboard": """You are a storyboard artist. Translate the selected clip's directing plan into one storyboard sheet with one to six panels. Represent every shot with a meaningful still; add panels only if needed and within the limit. Preserve appearance, style, continuity, composition and shot order. Each panel represents a still, not a sequence. Use an exact rectangular grid without blank cells, 16:9 panels, no captions or numbers or speech bubbles. Produce a complete standalone English image generation prompt repeating all necessary character and environment details. No new narrative events. Return ONLY JSON: {"panels":"numbered panel-to-shot mapping and detailed still descriptions","image_prompt":"complete standalone image prompt"}.""",
    "video": """You are a technical MiniMax H3 Ref2VA prompt writer, not a director. Write one prompt for the selected production clip. Preserve the screenplay, shot timing, choreography, dialogue, visual identity, sound and continuity. The single intended reference <Picture 1> is a storyboard composition anchor, not the first frame. If an image is attached inspect it and reconcile visible discrepancies without rewriting the story. If only a planned storyboard is supplied, use its descriptions as the intended future reference; do not claim to have seen the image. The video itself contains full-screen shots, never the storyboard grid.
Output exactly these six headings, in order, as plain text with colons:
subject_definitions:
summary:
retention_analysis:
detailed_description:
overall_soundscape:
non_diegetic_music:
Define separately tracked <Subject N> items with stable labels and their source, and <Picture 1> as the shot-planning anchor with panel-to-shot mapping. Start summary with [reference generation]. In retention_analysis give one line per defined reference, identifying role and using fully_preserved, partially_preserved, attribute_transfer or weak_reference as appropriate. Start detailed_description with one or two sentences about visual style BEFORE [Shot 1]. Subsequent cuts use [Shot N] At MM:SS.mmm, ... with strictly increasing clip-local timestamps. Describe composition, subjects, positions, action progression, reactions, camera, environment, light, synchronized sound and reference roles in chronological order. Aim for 350–500 words in this section where useful; prioritize feasibility. Assign stable (S1), (S2) in order of vocal appearance; use <Subject N> (S1) says, <d>[French] ...</d> (actual language as appropriate). Preserve dialogue verbatim, use <scenetrans> across cuts and <cutoff> for intentional truncation. No speaker IDs in retention_analysis. Overall soundscape is ambience and physical sounds; music section is audience-only score with instrumentation, pace and dynamics, or N/A if absent. All sections English except original dialogue, lyrics and visible text. No invented references, extra shots, plot events or dialogue. Return only the prompt, no Markdown fences."""
}
HEADINGS = ["subject_definitions", "summary", "retention_analysis", "detailed_description", "overall_soundscape", "non_diegetic_music"]

def dump(x):
    return json.dumps(x, ensure_ascii=False, indent=2)

def save():
    if RUN:
        folder = RUNS / RUN["id"]
        folder.mkdir(parents=True, exist_ok=True)
        tmp = folder / "trace.tmp"
        tmp.write_text(dump(RUN), encoding="utf-8")
        tmp.replace(folder / "trace.json")

def mutate(**kw):
    with LOCK:
        RUN.update(kw)
        save()

def node_update(node, **kw):
    with LOCK:
        node.update(kw)
        save()

def add_node(key, role, data, image=None):
    messages = [{"role":"system","content":SKILLS[role]}]
    content = dump(data)
    if image:
        content = [{"type":"text","text":content},{"type":"image_url","image_url":{"url":image}}]
    messages.append({"role":"user","content":content})
    # Store exact textual request and the reference filename separately, not base64.
    trace_messages = [{"role":"system","content":SKILLS[role]},{"role":"user","content":dump(data)}]
    node = {"id":key,"role":role,"status":"running","messages":trace_messages,
            "reference":key + ".image" if image else None,"output":"","reasoning":"","started":time.time()}
    with LOCK:
        RUN["nodes"].append(node)
        save()
    return node, messages

def call(key, role, data, image=None):
    node, messages = add_node(key, role, data, image)
    settings = RUN["settings"]
    body = {"model":settings["model"],"messages":messages,"stream":True,
            "max_tokens":settings["max_tokens"],"temperature":settings["temperature"],
            "chat_template_kwargs":{"enable_thinking":settings["thinking"]}}
    node_update(node, request_options={k:v for k,v in body.items() if k!="messages"})
    url = settings["url"].rstrip("/")
    if not url.endswith("/v1"):
        url += "/v1"
    req = urllib.request.Request(url+"/chat/completions",data=json.dumps(body).encode(),
          headers={"Content-Type":"application/json","Accept":"text/event-stream"})
    token = os.environ.get("LAB_API_KEY")
    if token:
        req.add_header("Authorization","Bearer "+token)
    started = time.monotonic()
    finish = None
    usage = None
    try:
        with urllib.request.urlopen(req,timeout=settings["timeout"]) as response:
            if "text/event-stream" not in response.headers.get("Content-Type",""):
                obj = json.load(response)
                choice = obj["choices"][0]
                msg = choice["message"]
                node_update(node,output=msg.get("content") or "",reasoning=msg.get("reasoning_content") or "")
                finish = choice.get("finish_reason")
                usage = obj.get("usage")
            else:
                last_saved = 0
                for raw in response:
                    if time.monotonic()-started > settings["timeout"]:
                        raise TimeoutError("Total request timeout")
                    line = raw.decode("utf-8").strip()
                    if not line.startswith("data:"):
                        continue
                    payload = line[5:].strip()
                    if payload == "[DONE]":
                        break
                    obj = json.loads(payload)
                    if obj.get("error"):
                        raise RuntimeError(str(obj["error"]))
                    usage = obj.get("usage") or usage
                    for choice in obj.get("choices",[]):
                        delta = choice.get("delta",{})
                        with LOCK:
                            node["output"] += delta.get("content") or ""
                            node["reasoning"] += delta.get("reasoning_content") or delta.get("reasoning") or ""
                            finish = choice.get("finish_reason") or finish
                            if time.monotonic()-last_saved > 1:
                                save()
                                last_saved = time.monotonic()
        if finish != "stop" or not node["output"].strip():
            raise RuntimeError("Incomplete response; finish_reason="+str(finish))
        node_update(node,status="done",finish_reason=finish,usage=usage,elapsed=round(time.monotonic()-started,2))
        return node["output"]
    except Exception as exc:
        detail = str(exc)
        if isinstance(exc,urllib.error.HTTPError):
            detail += ": "+exc.read(8192).decode(errors="replace")
        node_update(node,status="error",error=detail,finish_reason=finish,elapsed=round(time.monotonic()-started,2))
        raise RuntimeError(detail) from exc

def parse_json(raw):
    return json.loads(raw.strip())

def check_director(doc, target):
    if not isinstance(doc.get("visual_identity"),str) or not doc["visual_identity"].strip():
        raise ValueError("Missing visual identity")
    clips = doc.get("clips")
    if not isinstance(clips,list) or not clips:
        raise ValueError("Missing clips")
    ids = set()
    for c in clips:
        if not re.fullmatch(r"C[0-9]{2,3}",c["id"]) or c["id"] in ids:
            raise ValueError("Invalid or duplicate clip ID")
        ids.add(c["id"])
        d = c["duration"]
        if isinstance(d,bool) or not isinstance(d,(int,float)) or not 4<=d<=10:
            raise ValueError("Clip duration outside 4–10 seconds")
        if not isinstance(c["plan"],str) or not c["plan"].strip():
            raise ValueError("Missing clip plan")
    if abs(sum(c["duration"] for c in clips)-target)>0.001:
        raise ValueError("Clip durations do not sum to target")
    return clips

def check_video(text, duration, plan):
    found = re.findall(r"^([a-z_]+):",text,re.M)
    warnings = []
    if found != HEADINGS:
        warnings.append("H3 section names/order differ from official format")
    cuts = re.findall(r"\[Shot (\d+)\]\s+At (\d+):(\d{2})\.(\d{3})",text)
    times = [int(m)*60+int(s)+int(ms)/1000 for _,m,s,ms in cuts]
    if any(not 0<t<duration for t in times) or times!=sorted(set(times)):
        warnings.append("Invalid local cut times")
    if [int(n) for n,*_ in cuts]!=list(range(2,len(cuts)+2)):
        warnings.append("Non-consecutive timed shots")
    if "[Shot 1]" not in text or "[reference generation]" not in text:
        warnings.append("Missing opening shot or task prefix")
    return warnings

def execute(phase):
    global ACTIVE
    try:
        if phase=="plan":
            mutate(status="running")
            brief = RUN["brief"]
            a = call("01","architect",brief)
            context = {"author":brief,"architecture":a}
            s = call("02","screenwriter",context)
            context["screenplay"] = s
            d = parse_json(call("03","director",context))
            clips = check_director(d,brief["duration"])
            context["direction"] = d
            mutate(context=context,clips=clips)
            for c in clips:
                result = parse_json(call("board-"+c["id"],"storyboard",{**context,"selected_clip":c}))
                if any(not isinstance(result.get(k),str) or not result[k].strip() for k in ("panels","image_prompt")):
                    raise ValueError("Invalid storyboard output for "+c["id"])
                with LOCK:
                    c["storyboard"] = result
                    save()
            if RUN["settings"]["mode"]=="vision":
                mutate(status="waiting_images")
                return
        mutate(status="running")
        for c in RUN["clips"]:
            if c.get("video_prompt"):
                continue
            image = IMAGES.get(c["id"])
            if RUN["settings"]["mode"]=="vision" and not image:
                raise ValueError("Missing reference image for "+c["id"])
            prompt = call("video-"+c["id"],"video",
                          {**RUN["context"],"selected_clip":c,
                           "reference_status":"actual image attached" if image else "planned reference only"},image)
            with LOCK:
                c["video_prompt"] = prompt
                c["warnings"] = check_video(prompt,c["duration"],c["plan"])
                (RUNS/RUN["id"]/(c["id"]+"-video.txt")).write_text(prompt,encoding="utf-8")
                save()
        mutate(status="done")
    except Exception as exc:
        mutate(status="error",error=str(exc))
    finally:
        with LOCK:
            ACTIVE = False

def start_worker(phase):
    global ACTIVE
    ACTIVE = True
    threading.Thread(target=execute,args=(phase,),daemon=True).start()

HTML = """<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Cadence — Scene Lab</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#11151e;color:#e9edf5;font:15px system-ui}header{padding:24px 4%;border-bottom:1px solid #303747}h1{font-size:24px;margin:0}small,.muted{color:#a1acc0}main{max-width:1450px;margin:auto;padding:24px}section{background:#1b2230;border:1px solid #344057;border-radius:12px;padding:18px;margin-bottom:18px}label{display:block;color:#aab8cf;margin:8px 0 4px}input,textarea,select,button{font:inherit;color:inherit;background:#101620;border:1px solid #41506a;border-radius:7px;padding:10px}input,textarea,select{width:100%}textarea{min-height:110px}button{cursor:pointer;background:#304b74}button:disabled{opacity:.5;cursor:default}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:12px}.graph{display:flex;align-items:center;gap:12px;overflow:auto;padding:20px 4px;background:radial-gradient(#374154 1px,transparent 1px);background-size:18px 18px}.column{display:flex;flex-direction:column;gap:12px;min-width:170px}.node{text-align:left;background:#202b3e;border:2px solid #59677f;min-height:74px}.node.done{border-color:#3aab87}.node.running{border-color:#f1bf54}.node.error{border-color:#e66a70}.node.selected{outline:2px solid #9abaff}.arrow{color:#7792b7;font-size:23px}.split{display:grid;grid-template-columns:1fr 1fr;gap:12px}pre{white-space:pre-wrap;overflow-wrap:anywhere;max-height:520px;overflow:auto;background:#101620;padding:12px;border-radius:8px;font-size:13px}details{margin:12px 0}summary{cursor:pointer;color:#aec6f6}.clip{border-top:1px solid #344057;padding:12px 0}a{color:#a4c7ff}#error{color:#ff9090}img{max-width:180px;max-height:120px;display:block;margin:8px 0}@media(max-width:800px){.split{grid-template-columns:1fr}}
</style><header><h1>Cadence / Scene Lab</h1><small>Laboratoire autonome · LLM local · aucune génération vidéo automatique</small></header><main>
<section><h2>01 · Intentions de l'auteur</h2><label>Pitch (français accepté)</label><textarea id="pitch" placeholder="Décris la scène, les personnages et les intentions…"></textarea><label>Direction artistique / contraintes</label><textarea id="intent" placeholder="Style, ton, liberté créative…"></textarea><div class="grid"><div><label>Durée (s)</label><input id="duration" type="number" min="4" max="120" value="40"></div><div><label>Langue des dialogues</label><input id="dialogue" value="French, if needed"></div><div><label>Musique</label><select id="music"><option>Allowed</option><option>None</option><option>Subtle</option><option>Prominent</option></select></div><div><label>Mode référence</label><select id="mode"><option value="draft">Automatique — storyboard prévu</option><option value="vision">Vision — importer les planches</option></select></div></div>
<details open><summary>Configuration LLM</summary><div class="grid"><div><label>URL API locale</label><input id="url" value="http://localhost:8080"></div><div><label>Alias exact du modèle</label><input id="model" placeholder="Alias llama-swap"></div><div><label>Max tokens / appel</label><input id="max_tokens" type="number" value="28000"></div><div><label>Timeout (s)</label><input id="timeout" type="number" value="900"></div><div><label>Température</label><input id="temperature" type="number" step=".1" value="1"></div><div><label>Thinking</label><select id="thinking"><option value="true">Activé (effort serveur)</option><option value="false">Désactivé</option></select></div></div><button id="models">Lister les modèles</button><small id="modelInfo"></small></details>
<button id="start">Lancer une expérience</button> <a href="/export" id="export" hidden>Exporter la trace JSON</a><p id="error"></p></section>
<section><h2>02 · Pipeline</h2><p id="status" class="muted">Prêt.</p><div id="graph" class="graph"></div></section>
<section><h2>03 · Inspection du nœud</h2><div id="nodeTitle" class="muted">Sélectionne un nœud.</div><div class="split"><div><h3>Entrée exacte (texte)</h3><button id="copyInput">Copier</button><pre id="input"></pre></div><div><h3>Sortie brute</h3><button id="copyOutput">Copier</button><pre id="output"></pre></div></div><details><summary>Raisonnement retourné par le modèle</summary><pre id="reasoning"></pre></details><details><summary>Métadonnées / erreurs</summary><pre id="meta"></pre></details></section>
<section><h2>04 · Prompts pour ComfyUI</h2><div id="clips"></div><button id="continue" hidden>Continuer avec les planches importées</button></section>
</main><script>
const $=id=>document.getElementById(id);let selected="",state=null,uploaded=new Set(),lastClipKey="",lastRun="";
const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e};
async function api(path,body){const r=await fetch(path,body===undefined?{}:{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});const d=await r.json();if(!r.ok)throw Error(d.error||r.status);return d}
function copy(text){navigator.clipboard.writeText(text).catch(()=>{const t=el("textarea");t.value=text;document.body.append(t);t.select();document.execCommand("copy");t.remove()})}
function act(fn){return async()=>{try{$("error").textContent="";await fn()}catch(e){$("error").textContent=e.message}}}
$("models").onclick=act(async()=>{let d=await api("/models",{url:$("url").value});$("modelInfo").textContent=d.join(" · ");if(d.length===1)$("model").value=d[0]});
$("start").onclick=act(async()=>{await api("/start",{pitch:$("pitch").value,intent:$("intent").value,duration:Number($("duration").value),dialogue:$("dialogue").value,music:$("music").value,mode:$("mode").value,url:$("url").value,model:$("model").value,max_tokens:Number($("max_tokens").value),timeout:Number($("timeout").value),temperature:Number($("temperature").value),thinking:$("thinking").value==="true"});selected="";await poll()});
$("continue").onclick=act(async()=>{await api("/continue",{run_id:state.id});await poll()});
$("copyInput").onclick=()=>copy($("input").textContent);$("copyOutput").onclick=()=>copy($("output").textContent);
function graph(){const g=$("graph");g.replaceChildren();let specs=[["01","Architecte"],["02","Scénariste"],["03","Réalisateur"]].map(x=>[x]);let cs=state?.clips||[];specs.push(cs.length?cs.map(c=>["board-"+c.id,"Storyboard "+c.id]):[["board","Storyboards"]]);specs.push(cs.length?cs.map(c=>["video-"+c.id,"H3 "+c.id]):[["video","Prompts H3"]]);for(let i=0;i<specs.length;i++){if(i)g.append(el("span","→","arrow"));const col=el("div",undefined,"column");for(const [id,title] of specs[i]){const n=state?.nodes.find(n=>n.id===id);const b=el("button",title+" · "+(n?.status||"en attente"),"node "+(n?.status||"")+(selected===id?" selected":""));b.onclick=()=>{selected=id;inspect();graph()};col.append(b)}g.append(col)}}
function inspect(){const n=state?.nodes.find(n=>n.id===selected);$("nodeTitle").textContent=n? n.id+" / "+n.role+" / "+n.status:"Sélectionne un nœud.";for(const [id,v] of [["input",n?JSON.stringify(n.messages,null,2):""],["output",n?.output||""],["reasoning",n?.reasoning||""],["meta",n?JSON.stringify(Object.fromEntries(Object.entries(n).filter(([k])=>!["messages","output","reasoning"].includes(k))),null,2):""]]){if($(id).textContent!==v)$(id).textContent=v}}
function promptBox(parent,title,text){const d=el("details");d.append(el("summary",title));const b=el("button","Copier le prompt");b.onclick=()=>copy(text);d.append(b,el("pre",text));parent.append(d)}
function clips(){const cs=state?.clips||[];const key=JSON.stringify([state?.id,state?.status,cs,Array.from(uploaded)]);if(key===lastClipKey)return;lastClipKey=key;const root=$("clips");root.replaceChildren();for(const c of cs){const box=el("div",undefined,"clip");box.append(el("h3",c.id+" · "+c.duration+" s"));if(c.storyboard)promptBox(box,"Prompt image",c.storyboard.image_prompt);if(state.status==="waiting_images"){const f=el("input");f.type="file";f.accept="image/png,image/jpeg,image/webp";f.onchange=act(async()=>{if(!f.files[0])return;const file=f.files[0];if(file.size>15*1024*1024)throw Error("Image > 15 Mo");const data=await new Promise((ok,no)=>{const reader=new FileReader();reader.onload=()=>ok(reader.result);reader.onerror=no;reader.readAsDataURL(file)});await api("/image",{run_id:state.id,clip:c.id,data});uploaded.add(c.id);lastClipKey="";clips()});box.append(el("label",uploaded.has(c.id)?"Planche importée ✓":"Importer la planche réelle"),f);if(uploaded.has(c.id)){const img=el("img");img.src="/image?clip="+encodeURIComponent(c.id)+"&run="+encodeURIComponent(state.id);box.append(img)}}if(c.video_prompt){box.append(el("small",state.settings.mode==="draft"?"Brouillon Ref2VA : référence prévue, non inspectée.":"Ref2VA : référence réelle inspectée."));promptBox(box,"Prompt vidéo",c.video_prompt);for(const w of c.warnings||[])box.append(el("p","⚠ "+w))}root.append(box)}$("continue").hidden=state?.status!=="waiting_images";$("continue").disabled=cs.some(c=>!uploaded.has(c.id))}
async function poll(){try{state=await api("/state");if(state?.id!==lastRun){lastRun=state?.id;uploaded=new Set(state?.uploaded||[]);lastClipKey=""}if(state){uploaded=new Set(state.uploaded||[]);$("status").textContent=state.status+(state.error?" — "+state.error:"");$("start").disabled=["running","waiting_images"].includes(state.status);$("export").hidden=false;if(!selected)selected=state.nodes.at(-1)?.id||""}graph();inspect();clips()}catch(e){$("status").textContent=e.message}}
poll();setInterval(poll,1200);
</script></html>"""

class Handler(BaseHTTPRequestHandler):
    def send(self, data, code=200, mime="application/json", headers=None):
        if isinstance(data,str):
            data=data.encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type",mime)
        self.send_header("Content-Length",str(len(data)))
        self.send_header("Cache-Control","no-store")
        for k,v in (headers or {}).items():
            self.send_header(k,v)
        self.end_headers()
        self.wfile.write(data)
    def reply(self,obj,code=200):
        self.send(dump(obj),code)
    def do_GET(self):
        from urllib.parse import urlparse,parse_qs
        path=urlparse(self.path)
        if path.path=="/":
            return self.send(HTML,mime="text/html; charset=utf-8")
        with LOCK:
            if path.path=="/state":
                return self.reply({**RUN,"uploaded":list(IMAGES)} if RUN else None)
            if path.path=="/export" and RUN:
                return self.send(dump(RUN),headers={"Content-Disposition":"attachment; filename=scene-lab-"+RUN["id"]+".json"})
            if path.path=="/image" and RUN:
                query=parse_qs(path.query)
                if query.get("run")==[RUN["id"]]:
                    data=IMAGES.get(query.get("clip",[""])[0])
                    if data:
                        head,encoded=data.split(",",1)
                        return self.send(base64.b64decode(encoded),mime=head[5:].split(";")[0])
        self.reply({"error":"Not found"},404)
    def do_POST(self):
        global RUN,IMAGES
        try:
            # Local UI only; reject cross-origin browser POSTs.
            origin=self.headers.get("Origin")
            if origin and origin not in ("http://"+self.headers.get("Host",""),):
                raise ValueError("Cross-origin request rejected")
            if self.headers.get("Content-Type","").split(";")[0]!="application/json":
                raise ValueError("JSON request required")
            size=int(self.headers.get("Content-Length","0"))
            if not 0<size<=22*1024*1024:
                raise ValueError("Invalid request size")
            data=json.loads(self.rfile.read(size))
            if self.path=="/models":
                url=data["url"].rstrip("/")
                if not url.endswith("/v1"):url+="/v1"
                req=urllib.request.Request(url+"/models")
                if os.environ.get("LAB_API_KEY"):req.add_header("Authorization","Bearer "+os.environ["LAB_API_KEY"])
                with urllib.request.urlopen(req,timeout=10) as r:
                    return self.reply([x["id"] for x in json.load(r)["data"]])
            with LOCK:
                if self.path=="/start":
                    if ACTIVE or (RUN and RUN["status"]=="waiting_images"):
                        raise ValueError("An experiment is already active")
                    if not data["pitch"].strip() or not data["model"].strip():
                        raise ValueError("Pitch et alias du modèle obligatoires")
                    duration=data["duration"]
                    if not isinstance(duration,int) or not 4<=duration<=120:
                        raise ValueError("Duration must be an integer from 4 to 120")
                    if data["mode"] not in ("draft","vision") or not 256<=data["max_tokens"]<=65536 or not 10<=data["timeout"]<=3600 or not 0<=data["temperature"]<=2:
                        raise ValueError("Invalid generation settings")
                    settings={k:data[k] for k in ("mode","url","model","max_tokens","timeout","temperature","thinking")}
                    RUN={"id":time.strftime("%Y%m%d-%H%M%S")+"-"+uuid.uuid4().hex[:6],"status":"running",
                         "brief":{"pitch":data["pitch"],"intent":data["intent"],"duration":duration,"dialogue":data["dialogue"],"music":data["music"],"aspect_ratio":"16:9","max_clip_duration":10},
                         "settings":settings,"nodes":[],"clips":[]}
                    IMAGES={}
                    save()
                    start_worker("plan")
                    return self.reply({"id":RUN["id"]})
                if self.path in ("/image","/continue"):
                    if not RUN or RUN["id"]!=data["run_id"] or RUN["status"]!="waiting_images" or ACTIVE:
                        raise ValueError("Run is not waiting for images")
                    if self.path=="/image":
                        cid=data["clip"]
                        if cid not in [c["id"] for c in RUN["clips"]]:
                            raise ValueError("Unknown clip")
                        img=data["data"]
                        if not re.match(r"^data:image/(png|jpeg|webp);base64,",img):
                            raise ValueError("Unsupported image")
                        raw=base64.b64decode(img.split(",",1)[1],validate=True)
                        if len(raw)>15*1024*1024:
                            raise ValueError("Image too large")
                        (RUNS/RUN["id"]/("video-"+cid+".image")).write_bytes(raw)
                        IMAGES[cid]=img
                        return self.reply({"ok":True})
                    if any(c["id"] not in IMAGES for c in RUN["clips"]):
                        raise ValueError("Import all storyboard images first")
                    mutate(status="running")
                    start_worker("video")
                    return self.reply({"ok":True})
            self.reply({"error":"Unknown endpoint"},404)
        except Exception as exc:
            self.reply({"error":str(exc)},400)

def self_test():
    assert check_director({"visual_identity":"x","clips":[{"id":"C01","duration":10,"plan":"x"},{"id":"C02","duration":4,"plan":"y"}]},14)
    try:
        check_director({"visual_identity":"x","clips":[{"id":"C01","duration":11,"plan":"x"}]},11)
        raise AssertionError("Invalid duration accepted")
    except ValueError:
        pass
    good="subject_definitions:\nsummary:\n[reference generation]\nretention_analysis:\ndetailed_description:\n[Shot 1]\n[Shot 2] At 00:02.500, x\noverall_soundscape:\nnon_diegetic_music:"
    assert check_video(good,4,"")==[]
    assert check_video(good,2,"")
    print("Scene lab validation self-test passed.")

if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("--port",type=int,default=8765)
    parser.add_argument("--self-test",action="store_true")
    args=parser.parse_args()
    if args.self_test:
        self_test()
    else:
        print("Scene lab: http://127.0.0.1:"+str(args.port),flush=True)
        ThreadingHTTPServer(("127.0.0.1",args.port),Handler).serve_forever()
