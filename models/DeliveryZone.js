import mongoose from 'mongoose';

const deliveryZoneSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, unique: true, trim: true },
    description: { type: String, default: '', trim: true },
    deliveryCharge: { type: Number, min: 0, required: true, default: 0 },
    freeDeliveryMinOrder: { type: Number, min: 0, default: null },
    estimatedDelivery: { type: String, default: 'Delivery in 2–4 days', trim: true },
    isActive: { type: Boolean, default: true }
  },
  { timestamps: true }
);

const DeliveryZone =
  mongoose.models.DeliveryZone ||
  mongoose.model('DeliveryZone', deliveryZoneSchema);

export default DeliveryZone;
