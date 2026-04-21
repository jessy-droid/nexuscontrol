#!/bin/bash
# ══════════════════════════════════════════════════════════════
# NexusControl — Script d'installation pour Termux (Android)
# ══════════════════════════════════════════════════════════════
# Usage : bash install.sh
# ══════════════════════════════════════════════════════════════

set -e

echo ""
echo "╔══════════════════════════════════════════╗"
echo "║   NexusControl - Installation Termux     ║"
echo "╚══════════════════════════════════════════╝"
echo ""

# ── 1. Mise à jour des paquets Termux ─────────────────────
echo "[1/5] Mise à jour des paquets..."
pkg update -y && pkg upgrade -y

# ── 2. Installation Python et dépendances système ─────────
echo "[2/5] Installation de Python..."
pkg install -y python python-pip

# ── 3. Permissions stockage (pour parcourir les fichiers) ──
echo "[3/5] Demande d'accès au stockage..."
termux-setup-storage || echo "  ⚠ Ignoré (déjà accordé ou non disponible)"

# ── 4. Installation des paquets Python ────────────────────
echo "[4/5] Installation des dépendances Python..."
pip install --upgrade pip
pip install fastapi uvicorn[standard] python-multipart

# ── 5. Rendre les scripts exécutables ────────────────────
echo "[5/5] Configuration..."
chmod +x "$(dirname "$0")/server.py" 2>/dev/null || true
chmod +x "$(dirname "$0")/user-scripts/"*.sh 2>/dev/null || true

echo ""
echo "✅ Installation terminée !"
echo ""
echo "Pour démarrer le serveur NexusControl :"
echo "  cd $(dirname "$0")"
echo "  python3 server.py"
echo ""
echo "Le serveur écoutera sur le port 8080."
echo "Dans NexusControl, configurez :"
echo "  Base URL : http://100.74.67.125:8080"
echo "  WS URL   : ws://100.74.67.125:8080"
echo ""
echo "Pour le démarrer automatiquement au boot Termux,"
echo "ajoutez dans ~/.bashrc :"
echo "  python3 $(pwd)/server.py &"
echo ""
