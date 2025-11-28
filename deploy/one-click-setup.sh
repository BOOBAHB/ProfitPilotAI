#!/bin/bash

# ============================================
# Quantum AI Trader - One-Click VPS Setup
# Run this single script on a fresh Ubuntu VPS
# ============================================

set -e

echo ""
echo "╔════════════════════════════════════════╗"
echo "║   QUANTUM AI TRADER - VPS INSTALLER    ║"
echo "╚════════════════════════════════════════╝"
echo ""

# Colors
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
CYAN='\033[0;36m'
NC='\033[0m'

# Step 1: System Update
echo -e "${CYAN}[1/8] Updating system...${NC}"
apt update -y && apt upgrade -y

# Step 2: Install Node.js 20
echo -e "${CYAN}[2/8] Installing Node.js 20...${NC}"
curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
apt install -y nodejs git curl

# Step 3: Install PM2
echo -e "${CYAN}[3/8] Installing PM2...${NC}"
npm install -g pm2

# Step 4: Create app directory
echo -e "${CYAN}[4/8] Setting up directories...${NC}"
mkdir -p /root/quantum-trader
cd /root/quantum-trader

# Step 5: Get credentials
echo ""
echo -e "${YELLOW}════════════════════════════════════════${NC}"
echo -e "${YELLOW}  ENTER YOUR CREDENTIALS                ${NC}"
echo -e "${YELLOW}════════════════════════════════════════${NC}"
echo ""

echo -e "${GREEN}Enter your DATABASE_URL:${NC}"
echo "(Copy from Replit Secrets tab)"
read -r DATABASE_URL

echo ""
echo -e "${GREEN}Enter your METAAPI_TOKEN:${NC}"
read -r METAAPI_TOKEN

# Step 6: Create .env file
echo -e "${CYAN}[5/8] Creating configuration...${NC}"
cat > /root/quantum-trader/.env << EOF
DATABASE_URL=$DATABASE_URL
METAAPI_TOKEN=$METAAPI_TOKEN
NODE_ENV=production
PORT=5000
EOF

echo -e "${GREEN}Configuration saved!${NC}"

# Step 7: Download and setup code
echo ""
echo -e "${CYAN}[6/8] How do you want to get the code?${NC}"
echo "1) Git clone from repository"
echo "2) I will upload files manually later"
echo ""
read -p "Enter choice (1 or 2): " CODE_CHOICE

if [ "$CODE_CHOICE" = "1" ]; then
    echo ""
    echo -e "${GREEN}Enter your Git repository URL:${NC}"
    read -r GIT_URL
    git clone "$GIT_URL" /root/quantum-trader-temp
    mv /root/quantum-trader-temp/* /root/quantum-trader/
    rm -rf /root/quantum-trader-temp
    
    echo -e "${CYAN}[7/8] Installing dependencies...${NC}"
    cd /root/quantum-trader
    npm install
    
    echo -e "${CYAN}[8/8] Building application...${NC}"
    npm run build
    
    # Start with PM2
    echo -e "${CYAN}Starting trading bot...${NC}"
    pm2 start dist/index.js --name quantum-trader
    pm2 save
    pm2 startup
    
    echo ""
    echo -e "${GREEN}╔════════════════════════════════════════╗${NC}"
    echo -e "${GREEN}║      INSTALLATION COMPLETE! ✓          ║${NC}"
    echo -e "${GREEN}╚════════════════════════════════════════╝${NC}"
    echo ""
    echo "Your trading bot is now running!"
    echo ""
    echo "Commands you can use:"
    echo "  pm2 status     - Check status"
    echo "  pm2 logs       - View logs"
    echo "  pm2 restart quantum-trader - Restart"
    echo ""
else
    echo ""
    echo -e "${GREEN}╔════════════════════════════════════════╗${NC}"
    echo -e "${GREEN}║      SYSTEM READY FOR FILES            ║${NC}"
    echo -e "${GREEN}╚════════════════════════════════════════╝${NC}"
    echo ""
    echo "Upload your project files to: /root/quantum-trader/"
    echo ""
    echo "Then run these commands:"
    echo "  cd /root/quantum-trader"
    echo "  npm install"
    echo "  npm run build"
    echo "  pm2 start dist/index.js --name quantum-trader"
    echo "  pm2 save"
    echo ""
fi

echo "VPS IP: $(curl -s ifconfig.me)"
echo ""
