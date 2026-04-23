require('dotenv').config();
const express = require('express');
const cors    = require('cors');
require('./db/database'); // Asegura que la conexión a la base de datos se establezca al iniciar el servidor

const userRoutes        = require('./routes/user');
const categoryRoutes    = require('./routes/categories');
const transactionRoutes = require('./routes/transactions');
const marketRoutes      = require('./routes/market');
const assetRoutes       = require('./routes/assets');
const investmentRoutes  = require('./routes/investments');

const app = express();

app.use(cors({ origin: 'http://localhost:5173' }));
app.use(express.json());

app.use('/user',         userRoutes);
app.use('/categories',   categoryRoutes);
app.use('/transactions', transactionRoutes);
app.use('/market',       marketRoutes);
app.use('/assets',       assetRoutes);
app.use('/investments',  investmentRoutes);

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Servidor corriendo en puerto ${PORT}`));