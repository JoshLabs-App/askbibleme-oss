#!/bin/bash
# 重画服务启停：./redraw-ctl.sh start|stop|restart|status|log
L=com.joshua.askbible-redraw
P=~/Library/LaunchAgents/$L.plist
D=$(cd "$(dirname "$0")" && pwd)
case "$1" in
  start)  launchctl bootstrap gui/$(id -u) "$P" 2>&1; sleep 1; curl -s -m 3 http://127.0.0.1:8765/api/health; echo ;;
  stop)   launchctl bootout gui/$(id -u)/$L 2>&1; echo stopped ;;
  restart) "$0" stop; sleep 1; "$0" start ;;
  status) launchctl list | grep $L; curl -s -m 3 http://127.0.0.1:8765/api/health; echo ;;
  log)    tail -${2:-40} "$D/redraw-queue/server.log" ;;
  *) echo "用法: $0 start|stop|restart|status|log"; exit 1 ;;
esac
