# systemd Service Setup

To install the health daemon as a systemd service:

```bash
# Copy service file
sudo cp systemd/lingling-health-daemon.service /etc/systemd/system/

# Enable and start
sudo systemctl enable lingling-health-daemon
sudo systemctl start lingling-health-daemon

# Check status
sudo systemctl status lingling-health-daemon

# View logs
sudo journalctl -u lingling-health-daemon -f
```

To uninstall:
```bash
sudo systemctl stop lingling-health-daemon
sudo systemctl disable lingling-health-daemon
sudo rm /etc/systemd/system/lingling-health-daemon.service
```
