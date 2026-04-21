#!/bin/bash
# Exemple de script — affiche les infos système

echo "=== Infos système ==="
echo "Hostname : $(hostname)"
echo "Uptime   : $(uptime -p)"
echo "RAM      : $(free -h | awk '/Mem:/ {print $3 "/" $2}')"
echo "Disque   : $(df -h /data 2>/dev/null | awk 'NR==2 {print $3 "/" $2}' || df -h / | awk 'NR==2 {print $3 "/" $2}')"
echo "Batterie : $(cat /sys/class/power_supply/battery/capacity 2>/dev/null || echo 'N/A')%"
echo "Done."
