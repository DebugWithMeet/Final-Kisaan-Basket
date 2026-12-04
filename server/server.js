const dotenv = require('dotenv');
dotenv.config();

const express = require('express');
const cors = require('cors');
const connectDB = require('./config/db');
const Role = require('./models/Roles');
const authRoutes = require('./routes/authRoutes');
const productRoutes = require('./routes/productRoutes');
const orderRoutes = require('./routes/orderRoutes');
const adminRoutes = require('./routes/adminRoutes');

const app = express();
app.use(cors());
app.use(express.json({ limit: '5mb' }));

const seedRoles = async () => {
  const roles = ['CUSTOMER', 'FARMER', 'ADMIN'];
  for (let i = 0; i < roles.length; i++) {
    await Role.updateOne(
      { roleName: roles[i] },
      { $setOnInsert: { roleName: roles[i] } },
      { upsert: true }
    );
  }
  console.log('Roles ready');
};

app.use('/api/auth', authRoutes);
app.use('/api/products', productRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/payment', require('./routes/paymentRoutes'));
app.use('/api/customer', require('./routes/customerRoutes'));
app.use('/api/farmer', require('./routes/farmerRoutes'));
app.use('/api/reviews', require('./routes/reviewRoutes'));
app.use('/api/invoices', require('./routes/invoiceRoutes'));
app.use('/api/bills', require('./routes/billRoutes'));
app.use('/api/notifications', require('./routes/notificationRoutes'));

app.get('/', (req, res) => {
  res.send('Kisaan Basket Server Running');
});

const PORT = process.env.PORT || 5000;

connectDB().then(async () => {
  await seedRoles();
  app.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`));
});