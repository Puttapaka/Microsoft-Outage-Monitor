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

## 🎛️ Interactive Regional Features

### 1. Regional Server Location Selector
- Click any country pill in the top toolbar: **🇮🇳 India**, **🇦🇪 UAE**, **🇺🇸 USA**, **🇬🇧 UK**, etc.
- The dashboard immediately filters latency, HTTP reachability, and incident telemetry to that specific country's data centers.

### 2. Multi-Region Matrix View
- Toggle between **"🗂️ Cards View"** and **"📊 Global Matrix View"**.
- View a side-by-side comparative table showing all 10 web products across all 8 world regions with latency ($ms$) and operational health indicators.

### 3. Multi-Channel Notification Engine
- **Native macOS Desktop Notifications**: Backend fires notification banners into macOS Notification Center using `osascript`.
- **Browser Web Notifications**: HTML5 system alerts with product badges.
- **Synthesized Audio Sirens & Chimes**: Web Audio API tone generator (descending alarm for outages, harmonic triad for recovery, test pings).
- **Urgent Top Banner**: Automatically appears when Teams Web or Outlook Web has an outage.

### 4. Regional Outage Simulation & Chaos Lab
Test the notification subsystem with specific regional outage presets:
- 🇮🇳 **India**: *Teams Web App WebRTC Calling & Chat Disconnect*
- 🇦🇪 **UAE**: *Outlook on the Web (OWA) 503 Gateway Timeout*
- 🇺🇸 **USA**: *Entra ID Web Sign-In SSO & MFA Gateway Failure*
- 🇬🇧 **UK**: *SharePoint Online & OneDrive Web Sync Latency*
- **Custom Simulator**: Select any product + any country and trigger an outage on demand!
- **Reset All to Normal**: Restores all services and plays the harmonic recovery chime.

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
├── server.py              # Python HTTP server, regional latency engine & macOS osascript notifications
├── run.sh                 # Launcher script
├── README.md              # Documentation
└── static/
    ├── index.html         # Modern SPA dashboard with Regional Toolbar & Matrix View
    ├── styles.css         # Modern Fluent 2 / Dark UI design system
    ├── app.js             # Web Audio synthesizer, multi-region state & notification dispatcher
    └── microsoft.svg      # Microsoft brand vector asset
```
