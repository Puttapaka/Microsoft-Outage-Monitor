# 🚨 Microsoft 365 Web Apps & Global Outage Sentinel

A real-time health monitoring and notification tool designed to alert you instantly when **Microsoft Teams Web**, **Outlook on the Web (OWA)**, or other **Microsoft 365 Web Apps** experience an outage or degradation across **India**, the **UAE**, the **USA**, the **UK**, and other global server locations.

---

## 🌍 Global Server Locations & Edge PoPs

The Sentinel tracks and probes Microsoft's regional Edge PoPs and cloud data centers:

| Country / Region | Flag | Cities & Edge PoPs | Azure Data Centers | Typical Latency |
| :--- | :---: | :--- | :--- | :---: |
| **India** | 🇮🇳 | Pune, Mumbai, Chennai (`MAA-Edge / BOM-Edge`) | Central India & South India | ~26 ms |
| **UAE** | 🇦🇪 | Dubai, Abu Dhabi (`DXB-Edge / AUH-PoP`) | UAE North & UAE Central | ~45 ms |
| **USA** | 🇺🇸 | Virginia, Texas, California (`IAD-Edge / SJC-Edge`) | East US, Central US, West US 2 | ~190 ms |
| **United Kingdom** | 🇬🇧 | London, Cardiff (`LHR-Edge / CWL-PoP`) | UK South & UK West | ~128 ms |
| **Germany / EU** | 🇩🇪 | Frankfurt, Dublin, Amsterdam (`FRA-Edge`) | Germany West Central & North Europe | ~138 ms |
| **Singapore / APAC** | 🇸🇬 | Singapore (`SIN-Edge / SGP-PoP`) | Southeast Asia | ~52 ms |
| **Australia** | 🇦🇺 | Sydney, Melbourne (`SYD-Edge / MEL-PoP`) | Australia East & Southeast | ~135 ms |
| **Japan** | 🇯🇵 | Tokyo, Osaka (`TYO-Edge / KIX-PoP`) | Japan East & Japan West | ~115 ms |

---

## 💻 Tracked Microsoft Web Versions

Direct links and real-time monitoring for the web editions of all key Microsoft services:

1. **Microsoft Teams Web App**:
   - Web App URL: [`https://teams.microsoft.com/v2/`](https://teams.microsoft.com/v2/)
   - PWA / Web Client: WebSocket signaling, chat sync, and WebRTC audio/video meetings.
2. **Outlook on the Web (OWA)**:
   - Web App URL: [`https://outlook.office.com/mail/`](https://outlook.office.com/mail/)
   - Webmail, Exchange Online Web Access, online calendar scheduling, and address book.
3. **Microsoft 365 Web Apps (Office Online)**:
   - Web App URL: [`https://m365.cloud.microsoft`](https://m365.cloud.microsoft)
   - Browser editions of Word Online, Excel for the Web, and PowerPoint Online.
4. **Microsoft Entra ID Web Sign-In**:
   - Web App URL: [`https://login.microsoftonline.com`](https://login.microsoftonline.com)
   - Web Single Sign-On (SSO) gateway, multi-factor authentication (MFA) prompts.
5. **SharePoint Online Web**:
   - Web App URL: [`https://www.sharepoint.com`](https://www.sharepoint.com)
   - Intranet portals, document libraries, Microsoft Lists web UI.
6. **OneDrive for Web**:
   - Web App URL: [`https://onedrive.live.com`](https://onedrive.live.com)
   - Browser-based cloud storage browser, photo gallery, file sharing.
7. **Azure Cloud Web Console**:
   - Web App URL: [`https://portal.azure.com`](https://portal.azure.com)
   - Cloud management portal, Azure Resource Manager web dashboard.
8. **Microsoft 365 Admin Web Center**:
   - Web App URL: [`https://admin.microsoft.com`](https://admin.microsoft.com)
   - Tenant administration, license management, and service health portal.
9. **Power BI & Power Apps Web**:
   - Web App URL: [`https://app.powerbi.com`](https://app.powerbi.com)
   - Interactive business intelligence reports and Power Apps cloud runtime.
10. **Microsoft Defender Security Web Portal**:
    - Web App URL: [`https://security.microsoft.com`](https://security.microsoft.com)
    - SOC analyst console, threat detection, and incident response dashboard.

---

## The dashboard

- **Status at a glance**: the top of the page is blue when everything is up, amber when a service is degraded, red when one is down, and slate when status is unknown.
- **3D response times**: each service is a lane and each bar is one check, newest at the front. Slower checks are taller; outages are red towers. Drag to look around, hover over a bar to read it, or pick a service to fly to its lane.
- **Service details**: pick a service to see its latest, typical and slowest times, turn its alerts on or off, check it again, or open the app.
- **History**: the last 60 readings per service are kept in `history.json`, so they survive a restart. Simulated readings aren't saved.
- **3D library**: Three.js 0.170 loads from the jsDelivr CDN. If it can't load, the page shows flat charts instead.
- **Incidents**: what went down, when, and for how long.
- **Mac notifications**: sent by the server once per status change, after two failed checks in a row. The page never uses browser notifications or sounds.
- **Simulate outage**: try out the alerts. Live checks pause for that service until you choose End simulation.

Live checks run only from the machine running `server.py`. Region statuses change only during a simulation.

---

## 🚀 Quick Start

### Start Server & Launch Browser:
```bash
cd /Users/sai/Public/Projects/microsoft-outage-monitor
./run.sh
```
Or run directly with Python:
```bash
python3 /Users/sai/Public/Projects/microsoft-outage-monitor/server.py
```
Open **[http://localhost:8765](http://localhost:8765)** in your browser.

---

## 📂 Project Structure

```
microsoft-outage-monitor/
├── server.py              # Health checks, API and macOS notifications
├── run.sh                 # Launcher script
├── README.md              # Documentation
└── static/
    ├── index.html         # Page structure
    ├── styles.css         # Styles, light and dark
    ├── scene.js           # Three.js response-time scene
    ├── app.js             # Rendering and controls
    └── mark.svg           # App icon
```
