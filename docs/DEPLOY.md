# Publicar Mi Turno Simple en el servidor

El sitio es 100 % estático: solo archivos HTML/CSS/JS. No necesita Node, base de
datos ni nada corriendo en el servidor. GitHub Actions arma la carpeta `dist/` y
la sube por SSH con `rsync` en cada push a `main`.

Resultado: `https://miturnosimple.com/<negocio>/` (ej: `/tijeranegra/`).

## 1. Servidor (una sola vez)

Requisitos: Linux con nginx, `rsync` y acceso SSH.

```bash
sudo apt install -y nginx rsync
sudo mkdir -p /var/www/miturnosimple
sudo chown <usuario-deploy>:<usuario-deploy> /var/www/miturnosimple
```

> La carpeta tiene que ser **exclusiva** de este sitio: el deploy usa
> `rsync --delete` y borra ahí todo lo que no venga del build.

### nginx

`/etc/nginx/sites-available/miturnosimple`:

```nginx
server {
    listen 80;
    server_name miturnosimple.com www.miturnosimple.com;
    root /var/www/miturnosimple;
    index index.html;

    location / {
        try_files $uri $uri/ =404;
    }
    error_page 404 /404.html;

    # El service worker y el HTML no se cachean para que los cambios lleguen enseguida.
    location ~* (sw\.js|\.html|\.webmanifest)$ {
        add_header Cache-Control "no-cache";
    }
    # JS/CSS llevan ?v=<hash> en cada versión: se pueden cachear mucho.
    location /assets/ {
        add_header Cache-Control "public, max-age=31536000, immutable";
    }
}
```

```bash
sudo ln -s /etc/nginx/sites-available/miturnosimple /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
```

### HTTPS (obligatorio para instalar la app en el celular)

Con el dominio ya apuntando al servidor (registro A):

```bash
sudo apt install -y certbot python3-certbot-nginx
sudo certbot --nginx -d miturnosimple.com -d www.miturnosimple.com
```

## 2. Clave SSH para GitHub (una sola vez)

En cualquier máquina:

```bash
ssh-keygen -t ed25519 -C "deploy-miturnosimple" -f deploy_key -N ""
```

- `deploy_key.pub` → agregar al final de `~/.ssh/authorized_keys` del usuario de deploy en el servidor.
- `deploy_key` (privada) → va como secret en GitHub (paso 3). Después borrarla de la máquina.

Opcional, para fijar la huella del servidor:

```bash
ssh-keyscan -H miturnosimple.com
```

## 3. Secrets en GitHub

Repo → **Settings → Secrets and variables → Actions → New repository secret**:

| Secret | Valor |
|---|---|
| `DEPLOY_HOST` | IP o dominio del servidor |
| `DEPLOY_USER` | usuario SSH de deploy |
| `DEPLOY_SSH_KEY` | contenido completo de `deploy_key` (la privada) |
| `DEPLOY_PATH` | `/var/www/miturnosimple` |
| `DEPLOY_PORT` | opcional, si SSH no usa el 22 |
| `DEPLOY_KNOWN_HOSTS` | opcional, salida de `ssh-keyscan` |

Mientras falten, el workflow arma igual y avisa "Faltan secrets DEPLOY_*" sin fallar.

## 4. Probar

Repo → **Actions → Publicar → Run workflow**. Al terminar, entrar a
`https://miturnosimple.com/tijeranegra/`.

## Otras opciones de hosting

Como es estático, también sirve en Netlify, Vercel, Cloudflare Pages o GitHub Pages:
comando de build `node scripts/build.mjs`, carpeta a publicar `dist`. En ese caso
se puede borrar el job `deploy` del workflow.
