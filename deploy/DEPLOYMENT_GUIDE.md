# Quantum AI Trader - VPS Deployment Guide

## Prerequisites

- Ubuntu 22.04+ VPS (recommended: 2GB RAM, 2 CPU cores)
- SSH access to your VPS
- Your Neon PostgreSQL database credentials
- Your MetaAPI token

## Recommended VPS Providers for Low Latency

### For FP Markets (servers in Sydney/London):
1. **Vultr** - Sydney datacenter (~$12/mo)
2. **DigitalOcean** - Sydney datacenter (~$12/mo)
3. **Linode** - Sydney datacenter (~$12/mo)
4. **BeeksFX** - Specialized forex VPS (~$25/mo)

## Quick Start

### 1. Connect to Your VPS

```bash
ssh root@your-vps-ip
```

### 2. Download and Run Setup Script

```bash
# Download the setup script
curl -O https://raw.githubusercontent.com/your-repo/deploy/setup-vps.sh

# Make it executable
chmod +x setup-vps.sh

# Run the script
./setup-vps.sh
```

### 3. Manual Setup (Alternative)

If you prefer manual setup:

```bash
# Update system
sudo apt update && sudo apt upgrade -y

# Install Node.js 20
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs

# Install PM2
sudo npm install -g pm2

# Clone your project
git clone your-repo-url ~/quantum-trader
cd ~/quantum-trader

# Install dependencies
npm install

# Build the application
npm run build
```

### 4. Configure Environment Variables

Create a `.env` file in your project root:

```bash
nano ~/quantum-trader/.env
```

Add the following (replace with your actual values):

```env
# Database (from Neon/Replit)
DATABASE_URL=postgresql://user:password@host.neon.tech/neondb?sslmode=require

# MetaAPI
METAAPI_TOKEN=your-metaapi-token

# Server
NODE_ENV=production
PORT=5000
```

### 5. Start the Application

```bash
cd ~/quantum-trader

# Start with PM2
pm2 start deploy/ecosystem.config.js

# Save PM2 configuration
pm2 save

# Setup auto-start on reboot
pm2 startup
```

## Managing Your Trading Bot

### View Status
```bash
pm2 status
```

### View Logs
```bash
# All logs
pm2 logs quantum-trader

# Error logs only
pm2 logs quantum-trader --err

# Last 100 lines
pm2 logs quantum-trader --lines 100
```

### Restart Bot
```bash
pm2 restart quantum-trader
```

### Stop Bot
```bash
pm2 stop quantum-trader
```

### Real-time Monitoring
```bash
pm2 monit
```

## Security Recommendations

### 1. Setup Firewall
```bash
sudo ufw allow ssh
sudo ufw allow 5000/tcp  # If accessing web dashboard
sudo ufw enable
```

### 2. Create Non-Root User
```bash
adduser trader
usermod -aG sudo trader
su - trader
```

### 3. Setup SSH Keys
```bash
# On your local machine
ssh-keygen -t ed25519

# Copy to VPS
ssh-copy-id trader@your-vps-ip
```

### 4. Disable Password Auth
```bash
sudo nano /etc/ssh/sshd_config
# Set: PasswordAuthentication no
sudo systemctl restart sshd
```

## Monitoring & Alerts

### Setup PM2 Monitoring (Free)
```bash
pm2 install pm2-logrotate
pm2 set pm2-logrotate:max_size 10M
pm2 set pm2-logrotate:retain 7
```

### Email Alerts (Optional)
You can set up email alerts for crashes using PM2's built-in features or external monitoring services like UptimeRobot.

## Troubleshooting

### Bot not starting
```bash
# Check logs
pm2 logs quantum-trader --lines 50

# Check if port is in use
sudo lsof -i :5000

# Check Node.js version
node --version
```

### Database connection issues
```bash
# Test database connection
psql $DATABASE_URL -c "SELECT 1"
```

### High CPU/Memory
```bash
# Check resource usage
pm2 monit

# Restart if needed
pm2 restart quantum-trader
```

## Updating the Bot

```bash
cd ~/quantum-trader

# Pull latest changes
git pull origin main

# Install any new dependencies
npm install

# Rebuild
npm run build

# Restart
pm2 restart quantum-trader
```

## Expected Latency Improvements

| Location | Latency to FP Markets |
|----------|----------------------|
| US (Replit) | 150-300ms |
| London VPS | 20-50ms |
| Sydney VPS | 5-20ms |

For best results with FP Markets, choose a **Sydney-based VPS**.
