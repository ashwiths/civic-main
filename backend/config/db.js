const mongoose = require('mongoose');
const fs       = require('fs');
const path     = require('path');

let cachedPromise = null;
let seeded = false;

const connectDB = async () => {
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  if (!cachedPromise) {
    const isServerless = process.env.VERCEL === '1';
    cachedPromise = mongoose.connect(process.env.MONGODB_URI, {
      serverSelectionTimeoutMS: 15000,
      maxPoolSize: isServerless ? 10 : 50,
      minPoolSize: isServerless ? 0 : 5,
      socketTimeoutMS: 45000,
      family: 4, // Force IPv4 — fixes connection on Reliance/Jio IPv6 networks
    }).then(async (conn) => {
      console.log(`✅ MongoDB Connected: ${conn.connection.host}`);
      if (!seeded) {
        seeded = true;
        await seedContacts();
      }
      return conn.connection;
    }).catch((err) => {
      cachedPromise = null;
      console.error('❌ MongoDB Connection Error:', err.message);
      if (!isServerless) {
        process.exit(1);
      }
      throw err;
    });
  }

  return cachedPromise;
};

const seedContacts = async () => {
  try {
    const { Contact } = require('../models/models');
    const count = await Contact.countDocuments();
    if (count > 0) return;

    const dataPath = path.join(__dirname, '../data/tn_contacts.json');
    if (!fs.existsSync(dataPath)) return;

    const contacts = JSON.parse(fs.readFileSync(dataPath, 'utf-8'));
    await Contact.insertMany(contacts);
    console.log(`✅ Seeded ${contacts.length} Tamil Nadu official contacts`);
  } catch (err) {
    console.warn('⚠️  Contact seeding skipped:', err.message);
  }
};

module.exports = connectDB;
