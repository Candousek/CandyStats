# Nasazení CandyStats na server (Docker + Nginx reverse proxy)

Tento návod popisuje produkční spuštění na Linux serveru (Ubuntu / Debian) pomocí Docker Compose a Nginx reverse proxy s HTTPS certifikátem od Let's Encrypt.

## Jak je nasazení poskládané

- `Dockerfile` má dva cíle: `bot` (`apps/bot`) a `web` (`apps/web`).
- `docker-compose.yml` spouští oba kontejnery se sdíleným Docker volume `candystats_data` (`/app/data/candystats.db`) v režimu SQLite WAL.
- Webový dashboard poslouchá pouze na `127.0.0.1:3000`, takže není přímo vystavený do internetu.
- Nginx terminuje HTTPS na portech `80`/`443` a předává požadavky na `127.0.0.1:3000` se hlavičkami `X-Forwarded-Proto` a `X-Forwarded-Host`.

---

## 1. Příprava serveru a DNS

1. U registrátora domény nastav **DNS A záznam** (případně i `AAAA` pro IPv6) pro vybranou subdoménu (např. `stats.example.com`) na veřejnou IP adresu serveru.
2. Na serveru nainstaluj Docker (s pluginem `docker compose`), Nginx a Certbot:

```bash
sudo apt update
sudo apt install -y git ca-certificates curl nginx certbot python3-certbot-nginx
```

Docker Engine a Compose plugin nainstaluješ podle oficiálního návodu pro svou distribuci (případně na Ubuntu/Debianu přes oficiální Docker APT repozitář, aby byl dostupný příkaz `docker compose`). Ověření:

```bash
docker --version
docker compose version
```

---

## 2. Stažení projektu a konfigurace `.npmrc` a `.env`

1. Naklonuj repozitář na server (např. do `/opt/candystats`):

```bash
sudo mkdir -p /opt/candystats
sudo chown "$USER:$USER" /opt/candystats
git clone <URL_TVEHO_REPOZITARE> /opt/candystats
cd /opt/candystats
```

2. Vytvoř soubor `.npmrc` pro stažení privátního balíčku `@candousek/candyhandler` z GitHub Packages.
   - Na GitHubu vytvoř Personal Access Token (classic) s oprávněním `read:packages`.
   - Zapiš ho do `/opt/candystats/.npmrc` (tento soubor je v `.gitignore` i `.dockerignore` a během buildu se připojuje pouze jako BuildKit secret):

```ini
@candousek:registry=https://npm.pkg.github.com
//npm.pkg.github.com/:_authToken=TVUJ_GITHUB_PAT_TOKEN
```

```bash
chmod 600 /opt/candystats/.npmrc
```

3. Vytvoř `.env` z `.env.example` a doplň produkční hodnoty:

```bash
cp .env.example .env
chmod 600 .env
```

Vygeneruj silný `SESSION_SECRET`:

```bash
openssl rand -hex 32
```

Ukázka produkčního `/opt/candystats/.env` (nahraď doménu a ID):

```dotenv
DB_DIALECT=sqlite
SQLITE_PATH=/app/data/candystats.db

COMPACTION_HOURLY_RETENTION_DAYS=30
COMPACTION_DAILY_RETENTION_DAYS=365
LOG_LEVEL=info

DISCORD_TOKEN=TVUJ_BOT_TOKEN
DISCORD_CLIENT_ID=TVOJE_CLIENT_ID
DEV_GUILD_ID=
BOT_PREFIX=!
BOT_OWNER_ID=TVOJE_DISCORD_USER_ID

DISCORD_CLIENT_SECRET=TVUJ_CLIENT_SECRET
DISCORD_REDIRECT_URI=https://stats.example.com/api/auth/callback
SESSION_SECRET=SEM_VLOZ_VYGENEROVANY_32B_HEX
NEXT_PUBLIC_APP_URL=https://stats.example.com
WEB_PORT=3000
DEMO_MODE=false

NEXT_PUBLIC_GA_MEASUREMENT_ID=
```

> **Poznámka k `SQLITE_PATH`**: V kontejnerech je volume připojené do `/app/data`, proto nech `SQLITE_PATH=/app/data/candystats.db`. Migrace databáze probíhají automaticky při startu bota i webu.

### Změna portu (pokud už port `3000` používáš)

Zkontroluj na serveru, jestli na portu `3000` už něco neběží:

```bash
sudo ss -tulpn | grep :3000
```

Pokud je port obsazený (nebo chceš jiný):

1. V `.env` nastav např. `WEB_PORT=3010` (uvnitř kontejneru zůstává `3000`, Docker ho jen namapuje na `127.0.0.1:3010`).
2. V Nginx konfiguraci (`/etc/nginx/sites-available/candystats`) změň řádek `server 127.0.0.1:3000;` na `server 127.0.0.1:3010;`.
3. `DISCORD_REDIRECT_URI` a `NEXT_PUBLIC_APP_URL` neměň — zůstávají na `https://stats.example.com` bez čísla portu, protože zvenku chodí provoz přes Nginx (`443`).

---

## 3. Nastavení v Discord Developer Portalu

V aplikaci na [Discord Developer Portalu](https://discord.com/developers/applications):

1. **OAuth2 -> Redirects**: přidej přesnou URL:
   `https://stats.example.com/api/auth/callback`
2. **Bot -> Privileged Gateway Intents**: zapni:
   - **Server Members Intent**
   - **Message Content Intent**

---

## 4. Build a spuštění přes Docker Compose

Spusť build a oba kontejnery na pozadí:

```bash
cd /opt/candystats
docker compose up -d --build
```

Ověř, že oba kontejnery běží a dashboard odpovídá na zvoleném portu (výchozí `127.0.0.1:3000`, případně podle `WEB_PORT`):

```bash
docker compose ps
docker compose logs -f --tail=50
curl -I http://127.0.0.1:3000
```

Očekávaný výsledek u `curl -I` je `HTTP/1.1 200 OK` (pokud používáš jiný `WEB_PORT`, nahraď `3000` svým portem).

---

## 5. Konfigurace Nginx reverse proxy a SSL (HTTPS)

1. Zkopíruj připravenou šablonu z repozitáře do Nginxu:

```bash
sudo cp /opt/candystats/deploy/nginx/candystats.conf /etc/nginx/sites-available/candystats
```

2. Otevři `/etc/nginx/sites-available/candystats` a nahraď `stats.example.com` za svou skutečnou doménu:

```bash
sudo nano /etc/nginx/sites-available/candystats
```

3. Aktivuj konfiguraci a otestuj syntaxi Nginxu:

```bash
sudo ln -sf /etc/nginx/sites-available/candystats /etc/nginx/sites-enabled/candystats
sudo nginx -t
sudo systemctl reload nginx
```

4. Vystav HTTPS certifikát přes Certbot (automaticky upraví vhost pro port `443` a nastaví přesměrování HTTP -> HTTPS):

```bash
sudo certbot --nginx -d stats.example.com
```

5. Pokud používáš firewall UFW, povol SSH a Nginx a zkontroluj stav:

```bash
sudo ufw allow OpenSSH
sudo ufw allow 'Nginx Full'
sudo ufw enable
sudo ufw status
```

Po dokončení otevři `https://stats.example.com` a přihlas se přes Discord.

---

## 6. Údržba, aktualizace a zálohy

### Aktualizace na novou verzi

```bash
cd /opt/candystats
git pull
docker compose up -d --build
```

> Pokud změníš proměnnou začínající na `NEXT_PUBLIC_` (např. `NEXT_PUBLIC_APP_URL` nebo `NEXT_PUBLIC_GA_MEASUREMENT_ID`), je potřeba znovu přebuildit image (`docker compose up -d --build web`), protože Next.js je vkládá při buildu.

### Bezpečná záloha SQLite databáze za běhu

Protože SQLite běží v režimu WAL, nekopíruj jen samotný `.db` soubor `cp`, ale použij online `.backup()` přes `better-sqlite3`:

```bash
cd /opt/candystats
mkdir -p ./backups
docker compose exec -T bot node -e "
const Database = require('better-sqlite3');
const db = new Database('/app/data/candystats.db', { readonly: true });
db.backup('/app/data/backup.db').then(() => {
  db.close();
  console.log('Backup hotov');
});
"
docker compose cp bot:/app/data/backup.db "./backups/candystats-$(date +%F).db"
docker compose exec -T bot rm -f /app/data/backup.db
```

### Ruční spuštění kompakce dat

Bot spouští kompakci automaticky každý den v `03:30 UTC`. Pro ruční spuštění:

```bash
docker compose exec bot npm run db:compact
```

### Řešení častých problémů

- **`npm ci` selže při buildu na `@candousek/candyhandler`**: zkontroluj platnost a oprávnění `read:packages` v `.npmrc`.
- **OAuth vrátí `invalid_state` nebo chybu redirect URI**: ověř, že `DISCORD_REDIRECT_URI` v `.env`, adresa v prohlížeči (`https://...`) a záznam v Discord Developer Portalu jsou znak po znaku shodné.
- **`502 Bad Gateway` v Nginxu**: zkontroluj `docker compose ps` a `docker compose logs web`, jestli kontejner `web` běží a odpovídá na `127.0.0.1:3000`.
