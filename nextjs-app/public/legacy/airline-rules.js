/* Airline rules for the job screens: terminal, X-ray / K9 / RA3 security rules
 * and lithium restrictions per airline, from the operations contact workbook
 * ("Airline security Pro" and the BFS / TG / INTER airline lists).
 *
 * AirlineRules.codeFor(job)   -> "QR" from flightNo "QR837" or MAWB prefix "157-..."
 * AirlineRules.info(code)     -> { code, name, prefix, terminals, security, specialLoad, noLithiumMetal }
 * AirlineRules.warnings(job)  -> [{ level: "danger"|"warn"|"info", text }]
 * Update the data block when the workbook changes.
 */
(function (root) {
    "use strict";
    const DATA = {"3G":{"code":"3G","name":"MALAYSIA AIRLINE BERHAD","terminals":["TGINT"],"prefix":"232"},"3S":{"code":"3S","name":"DHL Aviation / European Air Transport","terminals":["BFS"],"prefix":"615"},"5J":{"code":"5J","name":"CEBU AIR","terminals":["BFS"],"prefix":"203"},"6E":{"code":"6E","name":"OMAN AIR","terminals":["BFS"]},"6P":{"code":"6P","name":"AIRASIA BERHAD","terminals":["BFS"],"prefix":"807"},"7C":{"code":"7C","name":"JEJU AIR","terminals":["BFS"],"prefix":"806"},"8K":{"code":"8K","name":"DHL Aviation / European Air Transport","terminals":["BFS"],"prefix":"615"},"AC":{"code":"AC","name":"AIR CANADA","terminals":["BFS"],"prefix":"014","specialLoad":["063-939 2424"],"security":{"terminal":"TG","xray":"accept SKID","etd":"Yes","note":"Interline (Ex BKK), Mostly will use JL, SQ and TG"}},"AF":{"code":"AF","name":"AIR FRANCE","terminals":["BFS"],"prefix":"057","security":{"terminal":"BFS","xray":"accept SKID","dense":"CTN Level","fullRa3":"Yes"}},"AI":{"code":"AI","name":"AIR INDIA","terminals":["BFS"],"prefix":"098"},"AY":{"code":"AY","name":"FINNAIR","terminals":["BFS"],"prefix":"105","security":{"terminal":"BFS","xray":"accept SKID","dense":"CTN Level","fullRa3":"No"}},"AZ":{"code":"AZ","terminals":["BFS"],"prefix":"055"},"B3":{"code":"B3","terminals":["TGINT"],"prefix":"786"},"BA":{"code":"BA","name":"BRITISH AIRWAY","terminals":["BFS"],"prefix":"125"},"BD":{"code":"BD","name":"AVIAENERGO","terminals":["TGINT"],"prefix":"765"},"BR":{"code":"BR","name":"EVA AIRWAYS CORPORATION","terminals":["TGINT"],"prefix":"695","security":{"terminal":"TG","xray":"accept SKID","etd":"Yes"}},"CA":{"code":"CA","name":"AIR CHINA","terminals":["TG"],"prefix":"999"},"CI":{"code":"CI","name":"CHINA AIRLINES","terminals":["TG"],"prefix":"297","security":{"terminal":"TG","xray":"accept SKID","dense":"CTN Level"}},"CK":{"code":"CK","name":"CHINA CARGO AIRLINES","terminals":["TGINT"],"prefix":"112"},"CV":{"code":"CV","name":"CARGOLUX AIRLINES","terminals":["TGINT"],"prefix":"172","security":{"terminal":"TG","xray":"accept SKID","dense":"CTN Level","fullRa3":"Yes","note":"Need to contact Terminal prior unlock seal."}},"CX":{"code":"CX","name":"CATHAY PACIFIC AIRWAYS","terminals":["TGINT"],"prefix":"160","security":{"terminal":"TG","xray":"accept SKID","dense":"CTN Level"}},"CZ":{"code":"CZ","name":"CHINA SOUTHERN AIRLINES","terminals":["TGINT"],"prefix":"784"},"D7":{"code":"D7","name":"THAI AIRASIA X COMPANY LIMITED","terminals":["BFS"],"prefix":"940"},"DL":{"code":"DL","name":"DELTA AIRLINES","terminals":["BFS"],"prefix":"006"},"EK":{"code":"EK","name":"EMIRATES","terminals":["BFS","TG"],"prefix":"176","security":{"terminal":"BFS","xray":"accept SKID","rescreenHub":"DXB","fullRa3":"No"}},"ET":{"code":"ET","name":"ETHIOPIAN AIRLINES ENTERPRISE","terminals":["BFS"],"prefix":"071"},"EY":{"code":"EY","name":"ETIHAD AIRWAYS","terminals":["BFS"],"prefix":"607","security":{"terminal":"BFS","xray":"accept SKID","rescreenHub":"AUH","fullRa3":"No"}},"FD":{"code":"FD","terminals":["TGINT"],"specialLoad":["FD419"]},"FM":{"code":"FM","name":"CHINA CARGO AIRLINES","terminals":["TGINT"],"prefix":"112"},"FY":{"code":"FY","name":"MALAYSIA AIRLINE BERHAD","terminals":["BFS"],"prefix":"232"},"GA":{"code":"GA","name":"GARUDA INDONESIA","terminals":["TGINT"],"prefix":"126"},"GF":{"code":"GF","name":"GULF AIR COMPANY","terminals":["BFS"],"prefix":"072","security":{"terminal":"BFS","xray":"accept SKID","dense":"CTN Level","k9":"EU - YES","fullRa3":"No","note":"rate will be a bit higher for shipment used K9 (THB. 1.00 / KGS)"}},"HO":{"code":"HO","name":"JUNEYAO AIRLINES","terminals":["TGINT"],"prefix":"018"},"HU":{"code":"HU","name":"HAINAN AIRLINES","terminals":["BFS"],"prefix":"880"},"HX":{"code":"HX","name":"HONG KONG AIRLINES","terminals":["BFS"],"prefix":"851"},"IX":{"code":"IX","name":"AIR INDIA","terminals":["BFS"],"prefix":"098"},"JG":{"code":"JG","name":"JIANGSU JINGDONG CARGO AIRLINE","terminals":["TGINT"],"prefix":"619"},"JL":{"code":"JL","name":"JAPAN AIRLINES","terminals":["TG"],"prefix":"131","security":{"terminal":"TG","xray":"accept SKID","etd":"Yes"}},"JQ":{"code":"JQ","name":"QANTAS AIRWAYS","terminals":["BFS"],"prefix":"081"},"JX":{"code":"JX","name":"STARLUX AIRLINES","terminals":["BFS","TGINT"],"prefix":"189"},"KE":{"code":"KE","name":"KOREAN AIR","terminals":["TG"],"prefix":"180","security":{"terminal":"TG","xray":"accept SKID","etd":"Yes"}},"KJ":{"code":"KJ","name":"ASIANA AIRLINES","terminals":["TGINT"],"prefix":"988"},"KL":{"code":"KL","name":"KLM ROYAL DUTCH AIRLINES","terminals":["BFS"],"prefix":"074","security":{"terminal":"BFS","xray":"accept SKID","fullRa3":"Yes"}},"KQ":{"code":"KQ","name":"KENYA AIRWAYS","terminals":["BFS"],"prefix":"706"},"KU":{"code":"KU","name":"KUWAIT AIRWAYS","terminals":["TGINT"],"prefix":"229","security":{"terminal":"TG","xray":"accept SKID","etd":"Yes","note":"Some shipment will have random open inspection"}},"KZ":{"code":"KZ","name":"ALL NIPPON AIRWAYS","terminals":["TGINT"],"prefix":"205","security":{"terminal":"TG","xray":"accept SKID","etd":"Yes"}},"LD":{"code":"LD","name":"AIR HONG KONG","terminals":["BFS"],"prefix":"288"},"LH":{"code":"LH","name":"LUFTHANSA CARGO AG","terminals":["BFS"],"prefix":"020","security":{"terminal":"BFS","xray":"accept SKID","dense":"CTN Level","k9":"YES","fullRa3":"No"}},"LQ":{"code":"LQ","terminals":["BFS"],"prefix":"014"},"LX":{"code":"LX","name":"SWISS INTERNATIONAL AIR LINES","terminals":["BFS"],"prefix":"724","security":{"terminal":"BFS","xray":"accept SKID","dense":"CTN Level","k9":"EU - YES USA - YES","fullRa3":"No","note":"rate will be a bit higher for shipment used K9 (THB. 2.00 / KGS)"}},"LY":{"code":"LY","name":"EL AL ISRAEL AIRLINES","terminals":["TGINT"],"prefix":"114"},"MF":{"code":"MF","name":"XIAMENAIR","terminals":["TGINT"],"prefix":"731"},"MH":{"code":"MH","name":"MALAYSIAN AIRLINE SYSTEM","terminals":["BFS"],"prefix":"232"},"MS":{"code":"MS","name":"EGYPTAIR","terminals":["TGINT"],"prefix":"077"},"MU":{"code":"MU","terminals":["TGINT"],"prefix":"112"},"N0":{"code":"N0","name":"Norse Atlantic Airways","terminals":["BFS"],"prefix":"506"},"NH":{"code":"NH","name":"ALL NIPPON AIRWAYS","terminals":["TGINT"],"prefix":"205","specialLoad":["Shockwatch"],"security":{"terminal":"TG","xray":"accept SKID","etd":"Yes"}},"NQ":{"code":"NQ","name":"ALL NIPPON AIRWAYS","terminals":["TGINT"],"prefix":"205","specialLoad":["Shockwatch"]},"O3":{"code":"O3","name":"SF AIRLINES","terminals":["TGINT"],"prefix":"921"},"OS":{"code":"OS","name":"LUFTHANSA CARGO AG","terminals":["BFS"],"prefix":"020"},"OZ":{"code":"OZ","name":"ASIANA AIRLINES","terminals":["TGINT"],"prefix":"988"},"PG":{"code":"PG","name":"BANGKOK AIRWAYS","terminals":["BFS"],"prefix":"829"},"PR":{"code":"PR","name":"PHILIPINE AIRLINE","terminals":["TGINT"],"prefix":"079"},"QF":{"code":"QF","name":"QANTAS AIRWAYS","terminals":["BFS"],"prefix":"081","security":{"terminal":"FRT-TG","xray":"accept SKID","etd":"Yes"}},"QR":{"code":"QR","name":"QATAR AIRWAYS","terminals":["BFS"],"prefix":"157","specialLoad":["Unaccept \"Lithium Metal Batteries\""],"noLithiumMetal":true,"security":{"terminal":"BFS","xray":"accept SKID","dense":"USA - if ex. DOH PAX need to be CTN level","k9":"EU - Yes USA - accept of ex. DOH use FRT","rescreenHub":"pending HQ","note":"contact : K.ใหม่ ปิยะวัตน์ 089-811-1903"}},"QY":{"code":"QY","name":"DHL Aviation / European Air Transport","terminals":["BFS"],"prefix":"615"},"RH":{"code":"RH","name":"HONG KONG AIR CARGO","terminals":["BFS"],"prefix":"828"},"RJ":{"code":"RJ","name":"ROYAL JORDANIAN","terminals":["BFS"],"prefix":"512"},"SK":{"code":"SK","name":"SCANDINAVIAN AIRLINES","terminals":["TGINT"],"prefix":"117"},"SL":{"code":"SL","terminals":["TG"],"prefix":"310"},"SQ":{"code":"SQ","name":"SINGAPORE AIRLINES","terminals":["TGINT"],"prefix":"618"},"SV":{"code":"SV","terminals":["BFS"],"prefix":"065"},"TG":{"code":"TG","name":"THAI AIRWAYS","terminals":["TG"],"prefix":"217","security":{"terminal":"TG","xray":"accept SKID","dense":"CTN Level"}},"TK":{"code":"TK","name":"TURKISH AIRLINES","terminals":["BFS"],"prefix":"235","security":{"terminal":"BFS","xray":"accept SKID","dense":"CTN Level","k9":"EU - YES USA - Pending","fullRa3":"Yes","note":"pending CTPAT approval"}},"TR":{"code":"TR","name":"SINGAPORE AIRLINES","terminals":["TGINT"],"prefix":"618"},"TW":{"code":"TW","name":"AIR CANADA","terminals":["BFS"],"prefix":"014","specialLoad":["063-939 2424"]},"UA":{"code":"UA","name":"UNITED AIRLINES CARGO","terminals":["TGINT"],"prefix":"016","security":{"terminal":"TG","xray":"accept SKID","etd":"Yes","note":"Intrerline (Ex BKK), Mostly will use JL and TG"}},"UO":{"code":"UO","name":"CATHAY PACIFIC AIRWAYS LTD","terminals":["BFS"],"prefix":"160"},"UU":{"code":"UU","terminals":["TGINT"],"prefix":"760"},"VN":{"code":"VN","name":"VIETNAM AIRLINES","terminals":["BFS"],"prefix":"738"},"VZ":{"code":"VZ","terminals":["TG"],"prefix":"683"},"WW":{"code":"WW","name":"MALAYSIA AIRLINE BERHAD","terminals":["BFS"],"prefix":"232"},"WY":{"code":"WY","name":"OMAN AIR","terminals":["BFS"],"security":{"terminal":"BFS","xray":"accept SKID","rescreenHub":"MCT","note":"Freight can Re-Xray at hub but has extra charge"}},"XJ":{"code":"XJ","name":"AIRASIA X","terminals":["TGINT"],"prefix":"940","specialLoad":["XJ600, XJ760, XJ612, XJ620, XJ700"]},"YP":{"code":"YP","name":"AIR P MIER","terminals":["BFS"],"prefix":"350"},"Z0":{"code":"Z0","name":"Norse Atlantic Airways","terminals":["BFS"],"prefix":"506"},"ZG":{"code":"ZG","name":"JAPAN AIRLINES","terminals":["TG"],"prefix":"131"},"ZH":{"code":"ZH","name":"SHENZHEN","terminals":["TG"],"prefix":"479"}};
    const byPrefix = {};
    for (const item of Object.values(DATA)) if (item.prefix && !byPrefix[item.prefix]) byPrefix[item.prefix] = item.code;
    const TERMINALS = [ "TG", "TGINT", "BFS" ];
    const TERMINAL_LABEL = { TG: "TG", TGINT: "TG Inter (INTER)", BFS: "BFS" };

    function codeFor(job) {
        if (!job) return "";
        const flight = String(job.flightNo || job.flightNumber || "").toUpperCase().replace(/\s+/g, "");
        const m = /^([A-Z0-9]{2})(?=\d)/.exec(flight);
        if (m && /[A-Z]/.test(m[1]) && DATA[m[1]]) return m[1];
        const mawb = String(job.mawbNumber || job.mawb || "").replace(/\D/g, "");
        if (mawb.length >= 3 && byPrefix[mawb.slice(0, 3)]) return byPrefix[mawb.slice(0, 3)];
        return m && /[A-Z]/.test(m[1]) ? m[1] : "";
    }

    const info = code => DATA[String(code || "").toUpperCase()] || null;

    const isLithium = job => Boolean(job && (job.isLithium || job.requiresLithiumDocs || /lithium/i.test(String(job.productType || ""))));

    function jobTerminal(job) {
        const value = String(job?.terminalDestination || job?.routeType || job?.destination || "").toUpperCase();
        return TERMINALS.includes(value) ? value : "";
    }

    function warnings(job) {
        const code = codeFor(job);
        const item = info(code);
        if (!item) return [];
        const out = [];
        const name = `${item.code}${item.name ? " " + item.name : ""}`;
        if (item.noLithiumMetal && isLithium(job)) out.push({ level: "danger", text: `${name} ไม่รับ Lithium Metal Batteries — ตรวจชนิดแบตก่อนส่ง` });
        const terminal = jobTerminal(job);
        if (terminal && item.terminals?.length && !item.terminals.includes(terminal)) {
            const sameBuilding = [ terminal, ...item.terminals ].every(t => t === "TG" || t === "TGINT");
            out.push({ level: sameBuilding ? "info" : "warn", text: `${name} ใช้ Terminal ${item.terminals.map(t => TERMINAL_LABEL[t] || t).join(" / ")} แต่งานนี้ตั้งไว้ ${TERMINAL_LABEL[terminal] || terminal}` });
        }
        const sec = item.security;
        if (sec) {
            if (/^yes/i.test(sec.fullRa3 || "")) out.push({ level: "warn", text: `${item.code}: ต้องเป็น Full RA3` });
            if (sec.dense) out.push({ level: "info", text: `${item.code}: ถ้าสินค้าแน่น (Dense) X-Ray ไม่ผ่าน → ${sec.dense}` });
            if (sec.etd) out.push({ level: "info", text: `${item.code}: ตรวจ ETD ได้ (${sec.etd})` });
            if (sec.k9) out.push({ level: "info", text: `${item.code}: K9 — ${sec.k9}` });
            if (sec.rescreenHub) out.push({ level: "info", text: `${item.code}: Re-screen ที่ Hub — ${sec.rescreenHub}` });
            if (sec.xray) out.push({ level: "info", text: `${item.code}: X-Ray ที่ BKK — ${sec.xray}` });
            if (sec.note) out.push({ level: "info", text: `${item.code}: ${sec.note}` });
        }
        for (const note of item.specialLoad || []) {
            if (item.noLithiumMetal && /lithium/i.test(note)) continue;
            out.push({ level: "info", text: `${item.code}: ${note}` });
        }
        return out;
    }

    const api = { codeFor, info, warnings, isLithium, jobTerminal, DATA };
    if (typeof module === "object" && module.exports) module.exports = api;
    else root.AirlineRules = api;
})(typeof window !== "undefined" ? window : globalThis);
