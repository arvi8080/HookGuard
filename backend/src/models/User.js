const bcrypt = require('bcrypt');
const mongoose = require('mongoose');

const BCRYPT_SALT_ROUNDS = 12;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 100
    },
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      maxlength: 254,
      unique: true,
      validate: {
        validator(value) {
          return EMAIL_PATTERN.test(value);
        },
        message: 'Email must be valid'
      }
    },
    password: {
      type: String,
      required: true,
      select: false,
      minlength: 8,
      maxlength: 72,
      validate: {
        validator(value) {
          return Buffer.byteLength(value, 'utf8') <= 72;
        },
        message: 'Password must be 72 bytes or fewer'
      }
    }
  },
  {
    timestamps: true,
    versionKey: false,
    toJSON: {
      transform(doc, ret) {
        delete ret.password;
        return ret;
      }
    }
  }
);

userSchema.pre('save', async function hashPassword() {
  if (!this.isModified('password')) {
    return;
  }

  this.password = await bcrypt.hash(this.password, BCRYPT_SALT_ROUNDS);
});

module.exports = mongoose.model('User', userSchema);
