# shared by the ship-sites scripts: folder name | GitHub repo | live address
site_repo() { case $1 in bafinstat) echo alanwu14832-bit/bafinstat;; ntubastat) echo alanwu14832-bit/NTUBAstat;; aloongstat) echo alanwu14832-bit/aloongstat;; *) return 1;; esac; }
site_url()  { case $1 in bafinstat) echo https://bafinstat.vercel.app;; ntubastat) echo https://ntubtstat.mbaw.workers.dev;; aloongstat) echo https://aloongstat.mbaw.workers.dev;; *) return 1;; esac; }
site_name() { case $1 in bafinstat) echo 系隊;; ntubastat) echo 校隊;; aloongstat) echo 霸龍;; *) return 1;; esac; }
ROOT=${SHIP_ROOT:-/home/user}
SITES=("$@"); [ ${#SITES[@]} -eq 0 ] && SITES=(bafinstat ntubastat aloongstat)
