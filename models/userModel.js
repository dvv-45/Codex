const mongoose = require('mongoose')
const validator = require('validator')
const bcrypt = require('bcryptjs')
const crypto = require('crypto')
const userSchema = mongoose.Schema({
       name : {
         type : String ,
         required : [true , "A user must have a name"]
       } ,
       email : {
        type : String ,
        required : [true , "A user must have an email"] ,
        unique : true ,
        lowercase : true ,
        validate : [validator.isEmail , "Enter a valid email"]
       } ,

       role : {
        type : String ,
        enum : ["user" , "guide" , "lead-guide" , "admin"] ,
        default : "user"
       }
       ,
       password : {
        type : String ,
         required : [true , "Please enter a password"] ,
         minlength : 8
       }
       ,
       confirmPassword : {
         type : String ,
         required : [true , "Please re-eneter password to confirm"] ,
         minlength : 8 ,
         validate : {
            validator : function(el) {
                 return el === this.password;
            }
            ,
            message : "Passwords are not same"
         }
       } , 
       passwordChangedAt : {
        type : Date ,
        default : Date.now()
       } ,
       passwordResetToken : String ,
       passwordChangedAtExpires : Date ,
       photo : String
})

 userSchema.pre('save' , async function (next) {
    if(!this.isModified('password'))return next();
    let encryptedPassword = await bcrypt.hash(this.password , 12)
    this.password = encryptedPassword
    this.confirmPassword = undefined
    next()
 })
 userSchema.pre('save' , function(next) {
      if(!this.isModified('password') || this.isNew)return next()
      this.passwordChangedAt = Date.now() - 1000;
      next()
 })
 userSchema.methods.checkPassword = async function(candidatePassword , userPassword) {         
         return (await bcrypt.compare(candidatePassword , userPassword ));
 }
 userSchema.methods.changedPasswordAfter = function(JWTTimeStamp) {
        if(this.passwordChangedAt) {

          const timeElapsedAfterChange = this.passwordChangedAt.getTime() / 1000 ;
          
          return timeElapsedAfterChange > JWTTimeStamp

        }
        return false;
 }

 userSchema.methods.createPasswordResetToken = function() {
  
     const resetToken = crypto.randomBytes(32).toString('hex')
     this.passwordResetToken = crypto.createHash('sha256').update (resetToken).digest('hex')

     this.passwordChangedAtExpires = Date.now() + 10 * 60 * 1000;
   
     return resetToken;


 }

 const User = mongoose.model("User" , userSchema)
 module.exports = User;