
/**
 * db.js - MongoDB connection configuration using Mongoose
 * Establishes and exports the database connection with retry logic.
 */

const mongoose = require('mongoose');

const connectDB = async () => {
  const mongoURI = process.env.MONGO_URI;

  if (!mongoURI) {
    throw new Error('MONGO_URI is missing in environment variables');
  }

  const options = {
    maxPoolSize: 10,
    serverSelectionTimeoutMS: 5000,
    socketTimeoutMS: 45000,
    family: 4,
  };

  while (true) {
    try {
      console.log('🔄 Attempting to connect to MongoDB...');

      const conn = await mongoose.connect(mongoURI, options);

      console.log(`✅ MongoDB Connected: ${conn.connection.host}`);
      console.log(`📂 Database: ${conn.connection.name}`);

      return conn;

    } catch (err) {
      console.error(`❌ MongoDB connection failed: ${err.message}`);
      console.log('🔄 Retrying in 5 seconds...');

      await new Promise(resolve => setTimeout(resolve, 5000));
    }
  }
};

// Graceful shutdown
const closeConnection = async (signal) => {
  try {
    await mongoose.connection.close();

    console.log(`🔌 MongoDB connection closed via ${signal}.`);
    process.exit(0);

  } catch (err) {
    console.error('❌ Error closing MongoDB connection:', err.message);
    process.exit(1);
  }
};

process.on('SIGINT', () => closeConnection('SIGINT'));
process.on('SIGTERM', () => closeConnection('SIGTERM'));

module.exports = connectDB;
