#!/bin/bash

# Package the Quantum AI Trader for VPS deployment
# Run this locally to create a deployment package

set -e

echo "Creating deployment package..."

# Create temp directory
PACKAGE_DIR="quantum-trader-deploy"
rm -rf $PACKAGE_DIR
mkdir -p $PACKAGE_DIR

# Copy essential files
echo "Copying source files..."
cp -r client $PACKAGE_DIR/
cp -r server $PACKAGE_DIR/
cp -r shared $PACKAGE_DIR/
cp -r deploy $PACKAGE_DIR/
cp package.json $PACKAGE_DIR/
cp package-lock.json $PACKAGE_DIR/ 2>/dev/null || true
cp tsconfig.json $PACKAGE_DIR/
cp vite.config.ts $PACKAGE_DIR/
cp tailwind.config.ts $PACKAGE_DIR/
cp postcss.config.js $PACKAGE_DIR/
cp drizzle.config.ts $PACKAGE_DIR/
cp components.json $PACKAGE_DIR/ 2>/dev/null || true

# Create .env.example
echo "Creating .env.example..."
cat > $PACKAGE_DIR/.env.example << 'EOF'
# Database Configuration (from Neon/Replit)
DATABASE_URL=postgresql://user:password@host.neon.tech/neondb?sslmode=require
PGDATABASE=neondb
PGHOST=your-host.neon.tech
PGUSER=your-username
PGPASSWORD=your-password
PGPORT=5432

# MetaAPI Configuration
METAAPI_TOKEN=your-metaapi-token-here

# Server Configuration
NODE_ENV=production
PORT=5000
EOF

# Create archive
echo "Creating archive..."
tar -czvf quantum-trader-vps.tar.gz $PACKAGE_DIR

# Cleanup
rm -rf $PACKAGE_DIR

echo ""
echo "=========================================="
echo "  Deployment package created!"
echo "=========================================="
echo ""
echo "File: quantum-trader-vps.tar.gz"
echo ""
echo "To deploy:"
echo "1. Upload to your VPS: scp quantum-trader-vps.tar.gz user@your-vps:/root/"
echo "2. SSH into VPS: ssh user@your-vps"
echo "3. Extract: tar -xzvf quantum-trader-vps.tar.gz"
echo "4. Run setup: cd quantum-trader-deploy && chmod +x deploy/setup-vps.sh && ./deploy/setup-vps.sh"
echo ""
