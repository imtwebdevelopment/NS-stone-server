import mongoose from 'mongoose';

const serviceablePincodeSchema = new mongoose.Schema(
  {
    pincode: { type: String, required: true, unique: true, trim: true },
    city: { type: String, required: true, trim: true },
    state: { type: String, required: true, trim: true },
    isServiceable: { type: Boolean, default: true },
    zone: { type: mongoose.Schema.Types.ObjectId, ref: 'DeliveryZone', default: null },
    deliveryCharge: { type: Number, min: 0, default: null },
    freeDeliveryMinOrder: { type: Number, min: 0, default: null },
    estimatedDelivery: { type: String, required: true, trim: true },
    deliveryMessage: { type: String, default: '' },
    isActive: { type: Boolean, default: true }
  },
  { timestamps: true }
);

const ServiceablePincode =
  mongoose.models.ServiceablePincode ||
  mongoose.model('ServiceablePincode', serviceablePincodeSchema);

export default ServiceablePincode;
