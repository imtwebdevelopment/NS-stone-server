import mongoose from 'mongoose';

const deliverySettingsSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true, default: 'default' },
    defaultDeliveryCharge: { type: Number, min: 0, default: 150 },
    freeDeliveryMinOrder: { type: Number, min: 0, default: 1999 },
    defaultEstimatedDelivery: { type: String, default: 'Delivery in 2–5 days', trim: true },
    allowUnlistedPincodes: { type: Boolean, default: true }
  },
  { timestamps: true }
);

const DeliverySettings =
  mongoose.models.DeliverySettings ||
  mongoose.model('DeliverySettings', deliverySettingsSchema);

export default DeliverySettings;
